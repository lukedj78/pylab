import { type DraftInput, listOwnDrafts, saveDraft } from "@pylab/services";
import { NextResponse } from "next/server";
import { jsonBody, withAuthorKey } from "@/lib/author-api";

/** GET /api/author/drafts — the key's own open drafts, with the state of their checks. */
export async function GET(request: Request) {
  return withAuthorKey(request, async (key) => NextResponse.json({ drafts: await listOwnDrafts(key) }));
}

/**
 * POST /api/author/drafts — saves a draft `{ id, type, band, position?, public, secret? }`: the next version of `id`,
 * or the key's open draft of it written again. 422 with every problem when it does not fit the schemas.
 */
export async function POST(request: Request) {
  return withAuthorKey(request, async (key) => {
    const body = await jsonBody(request);
    const saved = await saveDraft(key, {
      id: body.id as string,
      type: body.type as string,
      band: (body.band ?? null) as string | null,
      ...(body.position === undefined ? {} : { position: body.position as number }),
      public: body.public,
      secret: body.secret,
    } satisfies DraftInput);
    return NextResponse.json(saved, { status: 201 });
  });
}
