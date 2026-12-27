import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { payments } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Admin access required" },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { id } = await context.params;

    const [deleted] = await db
      .delete(payments)
      .where(eq(payments.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Admin payment DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete payment record" }, { status: 500 });
  }
}
