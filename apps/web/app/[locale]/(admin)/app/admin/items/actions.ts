"use server";

import { getDb } from "@pylab/db";
import {
  type ContentAuthor,
  type ContentCheckReport,
  checkDrafts,
  checkPublishedContent,
  createAuthorKey,
  DraftNotFoundError,
  DraftNotReadyError,
  deleteDraft,
  InvalidDraftError,
  type ItemRunReport,
  publishDrafts,
  revokeAuthorKey,
  runItemReference,
  saveDraft,
} from "@pylab/services";
import { revalidatePath } from "next/cache";
import { hasLocale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requirePermission } from "@/lib/access";

export type RunItemState = { status: "idle" } | { status: "done"; report: ItemRunReport } | { status: "error" };

/** I3: runs an item's reference solution against its tests on the trusted runner. Authors only; the run is never stored. */
export async function runItemAction(_previous: RunItemState, formData: FormData): Promise<RunItemState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { itemBank: ["author"] }, "/app/admin/items");
  try {
    const report = await runItemReference(actor, String(formData.get("item") ?? ""));
    return report ? { status: "done", report } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

export type CheckAllState =
  | { status: "idle" }
  | { status: "done"; report: ContentCheckReport & { release: number } }
  | { status: "error" };

/**
 * "Check everything" (#7): the content checks on the published release, on the trusted runner (no sandbox). Authors
 * only; nothing is stored. The report names ids and checks, never code.
 */
export async function checkAllAction(_previous: CheckAllState, formData: FormData): Promise<CheckAllState> {
  const requested = String(formData.get("locale"));
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const actor = await requirePermission(locale, { itemBank: ["author"] }, "/app/admin/items");
  try {
    return {
      status: "done",
      report: await checkPublishedContent(actor, undefined, undefined, undefined, {
        db: getDb(),
        userId: actor.userId,
      }),
    };
  } catch (error) {
    console.error("[admin/items] content check failed", error instanceof Error ? error.message : error);
    return { status: "error" };
  }
}

function localeOf(formData: FormData) {
  const requested = String(formData.get("locale"));
  return hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
}

/** The signed-in person as a content author: their role decides what they may write and publish. */
async function authorOf(locale: string, permission: "read" | "author") {
  const actor = await requirePermission(locale, { itemBank: [permission] }, "/app/admin/items");
  return { kind: "user", userId: actor.userId, role: actor.role } as const satisfies ContentAuthor;
}

const entryOf = (formData: FormData) => ({
  id: String(formData.get("id") ?? ""),
  version: Number(formData.get("version") ?? Number.NaN),
});

/** The editor's fields as typed: handed back with an error, so a refused save keeps what the author wrote. */
export type DraftFields = { id: string; type: string; band: string; position: string; public: string; secret: string };

export type SaveDraftState =
  | { status: "idle" }
  | {
      status: "error";
      reason: "json" | "invalid" | "generic";
      problems: string[];
      fields: DraftFields;
      /** Counts the refusals, so the form shows the fields again after each one. */
      attempt: number;
    };

/** I3 editor (#8): saves a draft (the next version, or the author's open draft again), then back to the list. */
export async function saveDraftAction(previous: SaveDraftState, formData: FormData): Promise<SaveDraftState> {
  const locale = localeOf(formData);
  const author = await authorOf(locale, "author");
  const field = (name: keyof DraftFields) => String(formData.get(name) ?? "");
  const fields: DraftFields = {
    id: field("id"),
    type: field("type"),
    band: field("band"),
    position: field("position"),
    public: field("public"),
    secret: field("secret"),
  };
  const attempt = previous.status === "error" ? previous.attempt + 1 : 1;
  const refused = (reason: "json" | "invalid" | "generic", problems: string[]): SaveDraftState => ({
    status: "error",
    reason,
    problems,
    fields,
    attempt,
  });
  const parse = (name: string, optional: boolean): { ok: true; value: unknown } | { ok: false } => {
    const text = String(formData.get(name) ?? "").trim();
    if (!text && optional) return { ok: true, value: undefined };
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      return { ok: false };
    }
  };
  const pub = parse("public", false);
  const secret = parse("secret", true);
  if (!pub.ok || !secret.ok) {
    return refused("json", [!pub.ok ? "public" : "secret"]);
  }
  const band = String(formData.get("band") ?? "");
  const position = String(formData.get("position") ?? "").trim();
  let saved: { id: string; version: number };
  try {
    saved = await saveDraft(author, {
      id: String(formData.get("id") ?? "").trim(),
      type: String(formData.get("type") ?? ""),
      band: band === "" ? null : band,
      ...(position === "" ? {} : { position: Number(position) }),
      public: pub.value,
      secret: secret.value,
    });
  } catch (error) {
    if (error instanceof InvalidDraftError) return refused("invalid", [...error.problems]);
    console.error("[admin/items] draft not saved", error instanceof Error ? error.name : error);
    return refused("generic", []);
  }
  revalidatePath(`/${locale}/app/admin/items`);
  redirect({ href: { pathname: "/app/admin/items", query: { draft: `${saved.id} v${saved.version}` } }, locale });
  return { status: "idle" };
}

export type DraftActionState =
  | { status: "idle" }
  | { status: "done" }
  | { status: "error"; reason: "not_ready" | "not_found" | "generic" };

/** I3 (#8): runs a draft's checks in the sandbox and stores the report on it. */
export async function checkDraftAction(_previous: DraftActionState, formData: FormData): Promise<DraftActionState> {
  const locale = localeOf(formData);
  const author = await authorOf(locale, "author");
  try {
    await checkDrafts(author, [entryOf(formData)]);
  } catch (error) {
    if (error instanceof DraftNotFoundError) return { status: "error", reason: "not_found" };
    console.error("[admin/items] draft check failed", error instanceof Error ? error.name : error);
    return { status: "error", reason: "generic" };
  }
  revalidatePath(`/${locale}/app/admin/items`);
  return { status: "done" };
}

/** I3 (#8): publishes a draft whose check is green: practice by an author, exam and placement by an admin. */
export async function publishDraftAction(_previous: DraftActionState, formData: FormData): Promise<DraftActionState> {
  const locale = localeOf(formData);
  const author = await authorOf(locale, "author");
  try {
    await publishDrafts(author, [entryOf(formData)]);
  } catch (error) {
    if (error instanceof DraftNotReadyError) return { status: "error", reason: "not_ready" };
    if (error instanceof DraftNotFoundError) return { status: "error", reason: "not_found" };
    console.error("[admin/items] publish failed", error instanceof Error ? error.name : error);
    return { status: "error", reason: "generic" };
  }
  revalidatePath(`/${locale}/app/admin/items`);
  return { status: "done" };
}

/** I3 (#8): deletes a draft: an author their own, an admin anyone's. */
export async function deleteDraftAction(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const author = await authorOf(locale, "author");
  await deleteDraft(author, entryOf(formData));
  revalidatePath(`/${locale}/app/admin/items`);
}

export type CreateKeyState =
  | { status: "idle" }
  | { status: "created"; token: string; name: string }
  | { status: "error"; reason: "name" | "generic" };

/** I3 (#8): makes an author API key; its token is shown once, in this answer, and never again. Admins only. */
export async function createKeyAction(_previous: CreateKeyState, formData: FormData): Promise<CreateKeyState> {
  const locale = localeOf(formData);
  const actor = await requirePermission(locale, { authorKey: ["manage"] }, "/app/admin/items");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { status: "error", reason: "name" };
  try {
    const { token } = await createAuthorKey(actor, { name });
    revalidatePath(`/${locale}/app/admin/items`);
    return { status: "created", token, name: name.slice(0, 60) };
  } catch {
    return { status: "error", reason: "generic" };
  }
}

/** I3 (#8): revokes an author API key; its next request is refused. Admins only. */
export async function revokeKeyAction(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const actor = await requirePermission(locale, { authorKey: ["manage"] }, "/app/admin/items");
  await revokeAuthorKey(actor, String(formData.get("id") ?? ""));
  revalidatePath(`/${locale}/app/admin/items`);
}
