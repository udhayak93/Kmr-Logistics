import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { tokens } from "@/db/schema";
import { requireApiSession } from "@/lib/session";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;

    const [updated] = await db
      .update(tokens)
      .set({
        printCount: sql`${tokens.printCount} + 1`,
        lastPrintedAt: new Date(),
      })
      .where(eq(tokens.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 });
    }

    return NextResponse.json({ token: updated });
  } catch (error) {
    console.error("Token reprint error:", error);
    return NextResponse.json({ error: "Failed to record token reprint" }, { status: 500 });
  }
}
