import { checkDrafts } from "@pylab/services";
import { NextResponse } from "next/server";
import { entriesOf, jsonBody, withAuthorKey } from "@/lib/author-api";

// The checks run every program of the drafts in the sandbox, one sandbox each: give them room.
export const maxDuration = 300;

/**
 * POST /api/author/drafts/check — `{ entries: [{ id, version }] }`: runs the checks of the key's drafts in the sandbox
 * and stores the report. A practice item whose checks are all green is published at once (`published`: the release).
 */
export async function POST(request: Request) {
  return withAuthorKey(request, async (key) => {
    const outcome = await checkDrafts(key, entriesOf(await jsonBody(request)));
    return NextResponse.json(outcome);
  });
}
