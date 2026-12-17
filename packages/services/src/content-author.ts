import { createHash, randomBytes } from "node:crypto";
import { roleCan } from "@pylab/auth/access";
import {
  buildContent,
  CONTENT_TYPES,
  ContentError,
  type ContentRow,
  type ContentType,
  createCurriculum,
  rowFingerprint,
} from "@pylab/curriculum";
import {
  type AdminAuditAction,
  type AuthorKeyRow,
  adminAuditRepository,
  authorKeyRepository,
  ContentPublishError,
  contentRepository,
  type Db,
  type DraftRow,
  getDb,
} from "@pylab/db";
import { expireCurriculum } from "./content.ts";
import { type ContentCheckRunner, type ContentProblem, checkContent } from "./content-check.ts";
import { type AdminActor, NotAllowedError } from "./invites.ts";
import { draftCheckRunner } from "./sandbox.ts";

/**
 * Writing, checking and publishing content without a deploy (#8).
 *
 * - A draft is a new version of an entry (an item, a lesson, an exam item…), written by a person with the author role
 *   in the admin, or by an "author" API key (Claude, a script). Drafts are written as content_author
 *   (withContentAuthor): the database itself lets an author see the curriculum except the published exam and
 *   placement banks, and write only its own drafts. Nothing else: no other table, no publish.
 * - A draft's checks are the content checks of #7 (`checkContent`) on the release its publish would make, run in the
 *   sandbox: nobody has reviewed a draft yet, so its programs never run on the trusted runner. The report is stored on
 *   the draft with a fingerprint of what was checked and the release it was checked against.
 * - Publishing needs a green report for exactly this draft on exactly the current release. Practice content is
 *   published by a person with the author role; exam and placement entries only by an admin; a key publishes nothing
 *   itself, except that a practice item it wrote is published at once when every check is green (Luca, 15 December
 *   2026).
 * - Every action, a key's too, goes to the admin record.
 */

/** Who writes a draft: a signed-in person (their role decides) or an author API key. */
export type ContentAuthor =
  | { readonly kind: "user"; readonly userId: string; readonly role: string | null }
  | { readonly kind: "key"; readonly keyId: string; readonly name: string };

/** The name a draft is written under (content_entries.created_by, app.author). */
export const authorIdOf = (author: ContentAuthor): string =>
  author.kind === "user" ? author.userId : `author-key:${author.keyId}`;

/** The exam and placement banks: published only by an admin, never read by a key. */
export const EXAM_CONTENT_TYPES: readonly ContentType[] = ["exam_item", "exam_form", "placement_item"];
const isExamType = (type: ContentType) => EXAM_CONTENT_TYPES.includes(type);
/** What a key's green check publishes at once: practice items. A lesson or a module waits for a person. */
const AUTO_PUBLISH_TYPES: readonly ContentType[] = ["item"];

export class DraftNotFoundError extends Error {
  constructor(readonly entry: string) {
    super(`no draft ${entry}`);
    this.name = "DraftNotFoundError";
  }
}

/** A draft that does not fit its schema, or refers to something that does not exist: every reason, by entry. */
export class InvalidDraftError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`invalid draft: ${problems.slice(0, 5).join("; ")}`);
    this.name = "InvalidDraftError";
  }
}

/** A publish refused: no green check of this very draft on the current release, or a newer version is published. */
export class DraftNotReadyError extends Error {
  constructor(
    readonly entry: string,
    readonly reason: "unchecked" | "problems" | "changed" | "stale" | "superseded",
  ) {
    super(`${entry} cannot be published: ${reason}`);
    this.name = "DraftNotReadyError";
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Author API keys

/** Every key starts with this, so a leaked one is easy to recognise (and to search for in a repository). */
export const AUTHOR_KEY_PREFIX = "pylab_ak_";
const TOKEN = /^pylab_ak_[A-Za-z0-9_-]{43}$/;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function audit(
  db: Db,
  author: ContentAuthor | AdminActor,
  action: AdminAuditAction,
  detail: Record<string, string | number | null>,
) {
  await adminAuditRepository.record(db, {
    action,
    actorUserId: "kind" in author && author.kind === "key" ? null : author.userId,
    targetUserId: null,
    detail: "kind" in author && author.kind === "key" ? { ...detail, key: author.keyId, keyName: author.name } : detail,
  });
}

/** Makes a key. The token is returned once, here, and never stored: only its hash is. Admins only. */
export async function createAuthorKey(
  actor: AdminActor,
  input: { name: string },
  db: Db = getDb(),
): Promise<{ id: string; token: string }> {
  if (!roleCan(actor.role, { authorKey: ["manage"] })) throw new NotAllowedError();
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new InvalidDraftError(["the key needs a name"]);
  const token = `${AUTHOR_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  const id = await authorKeyRepository.create(db, {
    name,
    tokenHash: hashToken(token),
    prefix: token.slice(0, AUTHOR_KEY_PREFIX.length + 4),
    createdBy: actor.userId,
  });
  await audit(db, actor, "author-key-create", { key: id, keyName: name });
  return { id, token };
}

export async function listAuthorKeys(actor: AdminActor, db: Db = getDb()): Promise<AuthorKeyRow[]> {
  if (!roleCan(actor.role, { authorKey: ["manage"] })) throw new NotAllowedError();
  return authorKeyRepository.list(db);
}

/** Revokes a key: its next request is refused (every request looks the key up). False when it was not active. */
export async function revokeAuthorKey(actor: AdminActor, id: string, db: Db = getDb()): Promise<boolean> {
  if (!roleCan(actor.role, { authorKey: ["manage"] })) throw new NotAllowedError();
  if (!/^[0-9a-f-]{36}$/.test(id)) return false;
  const revoked = await authorKeyRepository.revoke(db, id, actor.userId);
  if (revoked) await audit(db, actor, "author-key-revoke", { key: id, keyName: revoked.name });
  return revoked !== null;
}

/** The key a bearer token names, if it is active; null for anything else (malformed, unknown, revoked). */
export async function authenticateAuthorKey(token: string | null | undefined, db: Db = getDb()) {
  if (!token || !TOKEN.test(token)) return null;
  const key = await authorKeyRepository.useActive(db, hashToken(token));
  return key ? ({ kind: "key", keyId: key.id, name: key.name } as const satisfies ContentAuthor) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Drafts

const canWrite = (author: ContentAuthor) => author.kind === "key" || roleCan(author.role, { itemBank: ["author"] });

/** Whether `author` may publish an entry of this type by hand. A key never does (see `checkDrafts`). */
export function canPublishType(author: ContentAuthor | AdminActor, type: ContentType): boolean {
  if ("kind" in author && author.kind === "key") return false;
  const role = "role" in author ? author.role : null;
  return roleCan(role, { itemBank: [isExamType(type) ? "publish-exam" : "author"] });
}

/** Whether a person may see and change someone else's drafts and the published exam banks: admins. */
const isContentAdmin = (author: ContentAuthor | AdminActor) =>
  !("kind" in author && author.kind === "key") &&
  roleCan("role" in author ? author.role : null, { itemBank: ["publish-exam"] });

export type DraftInput = {
  id: string;
  type: string;
  band: string | null;
  position?: number;
  public: unknown;
  secret?: unknown;
};

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const BANDS = ["P1", "P2", "P3", "P4", "P5"];
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** A draft's two parts together: well over any real entry, far under what a request may carry. */
const MAX_DRAFT_BYTES = 200_000;

/** The shape of a request, before the schemas: what the database columns need. */
function draftShape(input: DraftInput): string[] {
  const problems: string[] = [];
  if (typeof input.id !== "string" || !ID.test(input.id)) problems.push("id: letters, digits, '.', '_' or '-'");
  if (!(CONTENT_TYPES as readonly string[]).includes(input.type))
    problems.push(`type: one of ${CONTENT_TYPES.join(", ")}`);
  if (input.band !== null && !BANDS.includes(input.band)) problems.push("band: P1 to P5, or null");
  if (input.position !== undefined && (!Number.isInteger(input.position) || Math.abs(input.position) > 1_000_000)) {
    problems.push("position: a whole number");
  }
  if (!isObject(input.public)) problems.push("public: an object");
  if (input.secret !== undefined && input.secret !== null && !isObject(input.secret))
    problems.push("secret: an object");
  if (JSON.stringify([input.public, input.secret ?? null]).length > MAX_DRAFT_BYTES)
    problems.push("the draft is too large");
  return problems;
}

/**
 * The release a publish of `drafts` would make: the published entries, the drafts in place of their ids. Throws
 * InvalidDraftError with every problem when it does not hold together (a schema, a reference).
 */
async function candidateRelease(db: Db, drafts: readonly ContentRow[], byKey = false) {
  const published = await contentRepository.loadPublished(db);
  const replaced = new Set(drafts.map((draft) => draft.id));
  const release = (published?.release ?? 0) + 1;
  try {
    const content = buildContent(release, [
      ...((published?.entries ?? []) as ContentRow[]).filter((entry) => !replaced.has(entry.id)),
      ...drafts,
    ]);
    return { base: published?.release ?? null, content, publishedVersions: published?.entries ?? [] };
  } catch (error) {
    if (error instanceof ContentError) {
      // The published release holds together, so the problems come from the drafts. A problem names an entry, a field
      // and the rule, never a value. A key is told only the problems of its own drafts: one about another entry (an
      // exam form that loses an item) could name exam ids.
      const ids = drafts.map((draft) => ` ${draft.id} `);
      const own = byKey
        ? error.problems.filter((problem) => ids.some((id) => ` ${problem} `.includes(id)))
        : error.problems;
      throw new InvalidDraftError(
        own.length > 0 ? own.slice(0, 50) : ["the draft breaks a reference held by another entry"],
      );
    }
    throw error;
  }
}

/**
 * Saves a draft: a new version of `input.id` (the next number), or the author's open draft of it written again. The
 * draft is validated with the schemas and references the app loads content with, as part of the release its publish
 * would make; nothing is written when it does not hold together.
 */
export async function saveDraft(
  author: ContentAuthor,
  input: DraftInput,
  db: Db = getDb(),
): Promise<{ id: string; version: number }> {
  if (!canWrite(author)) throw new NotAllowedError();
  const shape = draftShape(input);
  if (shape.length > 0) throw new InvalidDraftError(shape);
  const authorId = authorIdOf(author);
  const [own, latest] = await Promise.all([
    contentRepository.readAsAuthor(db, authorId, input.id),
    contentRepository.latestOf(db, input.id),
  ]);
  // An id keeps its type: a practice item cannot take the place of an exam item, nor the other way round.
  // The message does not say which type: a key must not learn which exam ids exist.
  if (latest && latest.type !== input.type) throw new InvalidDraftError(["type: this id belongs to another type"]);
  const version = own.draft?.version ?? (latest?.version ?? 0) + 1;
  const row: ContentRow = {
    id: input.id,
    version,
    type: input.type as ContentType,
    band: input.band as ContentRow["band"],
    position: input.position ?? 0,
    public: input.public,
    secret: input.secret ?? null,
  };
  try {
    await candidateRelease(db, [row], author.kind === "key");
  } catch (error) {
    if (error instanceof InvalidDraftError && author.kind === "key") {
      await audit(db, author, "content-draft-refused", { id: row.id, problems: error.problems.length });
    }
    throw error;
  }
  await contentRepository.saveAuthorDraft(db, authorId, {
    id: row.id,
    version,
    type: row.type,
    band: row.band,
    position: row.position,
    public: row.public as Record<string, unknown>,
    ...(isObject(input.secret) ? { secret: input.secret } : {}),
  });
  await audit(db, author, "content-draft-save", { id: row.id, version, type: row.type });
  return { id: row.id, version };
}

/** What a draft's stored report says about it now. */
export type DraftState = "unchecked" | "ok" | "problems" | "changed" | "stale";

type Verification = {
  ok: boolean;
  problems: ContentProblem[];
  fingerprint: string;
  /** The published release the check was made against (null before the first one). */
  base: number | null;
  at: string;
};

const verificationOf = (draft: DraftRow): Verification | null =>
  isObject(draft.verification) && typeof draft.verification.fingerprint === "string"
    ? (draft.verification as unknown as Verification)
    : null;

function stateOf(draft: DraftRow, latest: number | null): DraftState {
  const verification = verificationOf(draft);
  if (!verification) return "unchecked";
  if (verification.fingerprint !== rowFingerprint(draft)) return "changed";
  if (!verification.ok) return "problems";
  return verification.base === latest ? "ok" : "stale";
}

export type DraftSummary = {
  id: string;
  version: number;
  type: ContentType;
  band: string | null;
  title: { en: string; it: string } | null;
  /** Who wrote it: a person's name, or a key's. */
  author: { kind: "user" | "key"; name: string; mine: boolean };
  updatedAt: Date;
  state: DraftState;
  problems: ContentProblem[];
  /** Whether the reader may check, publish or delete it. */
  can: { check: boolean; publish: boolean; delete: boolean };
};

/** Every draft, for the admin (I3). Editors see them too, read-only. */
export async function listDrafts(actor: AdminActor, db: Db = getDb()): Promise<DraftSummary[]> {
  if (!roleCan(actor.role, { itemBank: ["read"] })) throw new NotAllowedError();
  const [drafts, latest, keys, names] = await Promise.all([
    contentRepository.listDrafts(db),
    contentRepository.latestRelease(db),
    roleCan(actor.role, { authorKey: ["manage"] }) ? authorKeyRepository.list(db) : Promise.resolve([]),
    contentRepository.authorNames(db),
  ]);
  const keyNames = new Map(keys.map((key) => [`author-key:${key.id}`, key.name]));
  const writer = roleCan(actor.role, { itemBank: ["author"] });
  const admin = isContentAdmin(actor);
  return drafts.map((draft) => {
    const state = stateOf(draft, latest);
    const pub = draft.public as { title?: { en?: unknown; it?: unknown } };
    const title =
      typeof pub.title?.en === "string" && typeof pub.title?.it === "string"
        ? { en: pub.title.en, it: pub.title.it }
        : null;
    const byKey = draft.createdBy.startsWith("author-key:");
    const mine = draft.createdBy === actor.userId;
    return {
      id: draft.id,
      version: draft.version,
      type: draft.type,
      band: draft.band,
      title,
      author: {
        kind: byKey ? "key" : "user",
        name:
          (byKey ? keyNames.get(draft.createdBy) : undefined) ?? names.get(draft.createdBy) ?? (byKey ? "key" : "?"),
        mine,
      },
      updatedAt: draft.updatedAt,
      state,
      problems: state === "problems" ? (verificationOf(draft)?.problems ?? []) : [],
      can: {
        check: writer,
        publish: state === "ok" && canPublishType(actor, draft.type),
        delete: mine || admin,
      },
    };
  });
}

/** One key's own drafts, for the author API. */
export async function listOwnDrafts(author: ContentAuthor, db: Db = getDb()) {
  if (!canWrite(author)) throw new NotAllowedError();
  const authorId = authorIdOf(author);
  const [drafts, latest] = await Promise.all([contentRepository.listDrafts(db), contentRepository.latestRelease(db)]);
  return drafts
    .filter((draft) => draft.createdBy === authorId)
    .map((draft) => {
      const state = stateOf(draft, latest);
      return {
        id: draft.id,
        version: draft.version,
        type: draft.type,
        state,
        problems: state === "problems" ? (verificationOf(draft)?.problems ?? []) : [],
      };
    });
}

/**
 * What an author may read of one id, to write its next version: the published version (with its secret part for
 * practice content; a published exam or placement entry only for an admin) and the author's own open draft.
 */
export async function readEntry(author: ContentAuthor, id: string, db: Db = getDb()) {
  if (!canWrite(author) && !(author.kind === "user" && roleCan(author.role, { itemBank: ["read"] }))) {
    throw new NotAllowedError();
  }
  if (!ID.test(id)) return { published: null, draft: null };
  const read = await contentRepository.readAsAuthor(db, authorIdOf(author), id);
  // What a key reads goes to the record too: it may read the secret part of practice items.
  if (author.kind === "key")
    await audit(db, author, "content-read", { id, found: read.published || read.draft ? 1 : 0 });
  if (read.published || !isContentAdmin(author)) return read;
  // An admin starts an exam or placement item's next version from the published one.
  return { ...read, published: await contentRepository.readPublished(db, id) };
}

export type DraftCheckOutcome = {
  ok: boolean;
  problems: readonly ContentProblem[];
  /** The release a key's green practice item went out in, at once. */
  published: number | null;
  runs: number;
  ms: number;
};

/**
 * Runs the checks of some drafts, in the sandbox, on the release their publish would make, and stores the report on
 * each. A key checks only its own drafts; a key's practice items are then published at once if every check is green.
 */
export async function checkDrafts(
  author: ContentAuthor,
  entries: readonly { id: string; version: number }[],
  { db = getDb(), runner }: { db?: Db; runner?: ContentCheckRunner } = {},
): Promise<DraftCheckOutcome> {
  if (!canWrite(author)) throw new NotAllowedError();
  if (entries.length === 0 || entries.length > 50) throw new InvalidDraftError(["check 1 to 50 drafts at a time"]);
  const drafts = await contentRepository.readDrafts(db, entries);
  for (const entry of entries) {
    const draft = drafts.find((d) => d.id === entry.id && d.version === entry.version);
    // A key does not learn whether someone else's draft exists.
    if (!draft || (author.kind === "key" && draft.createdBy !== authorIdOf(author))) {
      throw new DraftNotFoundError(`${entry.id} v${entry.version}`);
    }
  }
  const started = Date.now();
  let base: number | null;
  let report: { ok: boolean; problems: readonly ContentProblem[]; runs: number };
  try {
    const candidate = await candidateRelease(db, drafts, author.kind === "key");
    base = candidate.base;
    report = await checkContent(createCurriculum(candidate.content), runner ?? draftCheckRunner(), {
      only: new Set(drafts.map((draft) => draft.id)),
      // The sandbox allows 10 at once on the Hobby plan; leave room for learners.
      concurrency: 4,
    });
  } catch (error) {
    if (!(error instanceof InvalidDraftError)) throw error;
    base = await contentRepository.latestRelease(db);
    report = {
      ok: false,
      problems: error.problems.map((problem) => ({
        id: problem.split(" ")[1] ?? "?",
        check: "valid_content",
        detail: problem,
      })),
      runs: 0,
    };
  }
  const at = new Date().toISOString();
  for (const draft of drafts) {
    const verification: Verification = {
      ok: report.ok,
      problems: report.problems.slice(0, 100) as ContentProblem[],
      fingerprint: rowFingerprint(draft),
      base,
      at,
    };
    await contentRepository.setVerification(db, draft, verification);
  }
  await audit(db, author, "content-check", {
    ids: drafts
      .map((draft) => `${draft.id} v${draft.version}`)
      .join(", ")
      .slice(0, 500),
    problems: report.problems.length,
  });
  let published: number | null = null;
  if (author.kind === "key" && report.ok && drafts.every((draft) => AUTO_PUBLISH_TYPES.includes(draft.type))) {
    try {
      published = await publishChecked(db, author, drafts, base);
    } catch (error) {
      // Another release came out, the draft changed or the key was revoked while the check ran: the report stands, and
      // the draft waits for a new check.
      if (
        !(error instanceof ContentPublishError) &&
        !(error instanceof DraftNotReadyError) &&
        !(error instanceof NotAllowedError) &&
        !(error instanceof DraftNotFoundError)
      ) {
        throw error;
      }
    }
  }
  return { ok: report.ok, problems: report.problems, published, runs: report.runs, ms: Date.now() - started };
}

/** Publishes drafts whose report is green, as one release, on the release they were checked against. */
async function publishChecked(
  db: Db,
  author: ContentAuthor,
  drafts: readonly DraftRow[],
  base: number | null,
): Promise<number> {
  // A key revoked while its check ran publishes nothing.
  if (author.kind === "key" && !(await authorKeyRepository.isActive(db, author.keyId))) throw new NotAllowedError();
  const release = await contentRepository.publish(db, {
    entries: drafts.map((draft) => ({ id: draft.id, version: draft.version })),
    publishedBy: authorIdOf(author),
    note: `Published from the admin: ${drafts.map((draft) => draft.id).join(", ")}`.slice(0, 500),
    expectLatest: base,
    // Under the publish's lock: each draft is still exactly what its green check saw (a draft written again while it
    // was checked is refused).
    guard: (now) => {
      for (const draft of drafts) {
        const current = now.find((row) => row.id === draft.id && row.version === draft.version);
        if (!current) throw new DraftNotFoundError(`${draft.id} v${draft.version}`);
        const state = stateOf(current, base);
        if (state !== "ok") throw new DraftNotReadyError(draft.id, state);
      }
    },
  });
  expireCurriculum(db);
  await audit(db, author, "content-publish", {
    ids: drafts
      .map((draft) => `${draft.id} v${draft.version}`)
      .join(", ")
      .slice(0, 500),
    release,
  });
  return release;
}

/**
 * Publishes drafts by hand, as one release: practice content by an author, exam and placement entries by an admin.
 * Each draft needs a green check of exactly its content on exactly the current release, and no newer version
 * published meanwhile.
 */
export async function publishDrafts(
  author: ContentAuthor,
  entries: readonly { id: string; version: number }[],
  db: Db = getDb(),
): Promise<{ release: number }> {
  if (author.kind !== "user") throw new NotAllowedError();
  if (entries.length === 0 || entries.length > 50) throw new InvalidDraftError(["publish 1 to 50 drafts at a time"]);
  const drafts = await contentRepository.readDrafts(db, entries);
  const latest = await contentRepository.latestRelease(db);
  for (const entry of entries) {
    const draft = drafts.find((d) => d.id === entry.id && d.version === entry.version);
    if (!draft) throw new DraftNotFoundError(`${entry.id} v${entry.version}`);
    if (!canPublishType(author, draft.type)) throw new NotAllowedError();
    const state = stateOf(draft, latest);
    if (state !== "ok") throw new DraftNotReadyError(draft.id, state === "changed" ? "changed" : state);
    const newest = await contentRepository.latestPublishedVersion(db, draft.id);
    if (newest !== null && newest > draft.version) throw new DraftNotReadyError(draft.id, "superseded");
  }
  try {
    return { release: await publishChecked(db, author, drafts, latest) };
  } catch (error) {
    // Someone published in between: the check no longer speaks for the release this one would make.
    if (error instanceof ContentPublishError) {
      throw new DraftNotReadyError(entries[0]?.id ?? "?", /newer than/.test(error.message) ? "superseded" : "stale");
    }
    throw error;
  }
}

/** Deletes a draft: an author or a key its own, an admin anyone's. */
export async function deleteDraft(
  author: ContentAuthor,
  entry: { id: string; version: number },
  db: Db = getDb(),
): Promise<boolean> {
  if (!canWrite(author)) throw new NotAllowedError();
  const gone = isContentAdmin(author)
    ? await contentRepository.deleteDraft(db, entry.id, entry.version)
    : await contentRepository.deleteAuthorDraft(db, authorIdOf(author), entry.id, entry.version);
  if (gone) await audit(db, author, "content-draft-delete", { id: entry.id, version: entry.version });
  return gone;
}
