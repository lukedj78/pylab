import { deleteDraft } from "@pylab/services";
import { NextResponse } from "next/server";
import { withAuthorKey } from "@/lib/author-api";

/** DELETE /api/author/drafts/:id/:version — deletes one of the key's own drafts. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  return withAuthorKey(request, async (key) => {
    const { id, version } = await params;
    const gone = Number.isInteger(Number(version)) && (await deleteDraft(key, { id, version: Number(version) }));
    return gone ? new NextResponse(null, { status: 204 }) : NextResponse.json({ error: "not_found" }, { status: 404 });
  });
}
