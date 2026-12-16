import { readEntry } from "@pylab/services";
import { NextResponse } from "next/server";
import { withAuthorKey } from "@/lib/author-api";

/**
 * GET /api/author/entries/:id — what the key may read of one entry, to write its next version: the published version
 * (with its secret part for practice content; nothing for a published exam or placement entry) and its own open draft.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAuthorKey(request, async (key) => {
    const { id } = await params;
    const entry = await readEntry(key, id);
    if (!entry.published && !entry.draft) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(entry);
  });
}
