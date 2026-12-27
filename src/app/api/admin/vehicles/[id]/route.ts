import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { vehicles, trips } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function DELETE(
  req: NextRequest,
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
    const cascade = req.nextUrl.searchParams.get("cascade") === "true";

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(vehicles)
        .where(eq(vehicles.id, id))
        .limit(1);

      if (!existing) return { notFound: true as const };

      const tripCountRes = await tx.execute(
        sql`SELECT COUNT(*)::int AS cnt FROM trips WHERE vehicle_id = ${id}`
      );
      const linkedTrips = Number(tripCountRes.rows[0]?.cnt ?? 0);

      if (linkedTrips > 0 && !cascade) {
        return { conflict: true as const, linkedTrips };
      }

      if (linkedTrips > 0 && cascade) {
        // Deleting trips cascades tokens & payments
        await tx.delete(trips).where(eq(trips.vehicleId, id));
      }

      await tx.delete(vehicles).where(eq(vehicles.id, id));
      return { ok: true as const, deletedTrips: linkedTrips };
    });

    if ("notFound" in result) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }
    if ("conflict" in result) {
      return NextResponse.json(
        {
          error: `Vehicle has ${result.linkedTrips} recorded trip(s). Confirm cascade delete to remove vehicle and its linked trips, tokens, and payments.`,
          linkedTrips: result.linkedTrips,
          requiresCascade: true,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, deletedId: id, deletedTrips: result.deletedTrips });
  } catch (error) {
    console.error("Admin vehicle DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete vehicle" }, { status: 500 });
  }
}
