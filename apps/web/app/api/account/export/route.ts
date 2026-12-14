import { exportMyData } from "@pylab/services";
import { NextResponse } from "next/server";
import { currentAccess } from "@/lib/access";

export const dynamic = "force-dynamic";

/**
 * GDPR art. 15 and 20 (board F2, "Export my data"): the signed-in person downloads everything PyLab stores about them
 * as one JSON file: progress, submitted code, answers, exams and the placement estimates. Only their own data: the
 * user id comes from the verified session, never from the request. Not while an admin sees the app as the person.
 */
export async function GET() {
  const access = await currentAccess().catch(() => null);
  if (!access) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (access.impersonatedBy) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const data = await exportMyData({ userId: access.caller.userId });
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  const day = data.exportedAt.slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="pylab-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
