import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireAdminApiSession } from "@/lib/session";

export async function GET() {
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
    const res = await db.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM trips) AS trips,
        (SELECT COUNT(*)::int FROM tokens) AS tokens,
        (SELECT COUNT(*)::int FROM vehicles) AS vehicles,
        (SELECT COUNT(*)::int FROM customers) AS customers,
        (SELECT COUNT(*)::int FROM drivers) AS drivers,
        (SELECT COUNT(*)::int FROM payments) AS payments,
        (SELECT COUNT(*)::int FROM "user") AS users
    `);

    const r = res.rows[0] || {};
    return NextResponse.json({
      counts: {
        trips: Number(r.trips ?? 0),
        tokens: Number(r.tokens ?? 0),
        vehicles: Number(r.vehicles ?? 0),
        customers: Number(r.customers ?? 0),
        drivers: Number(r.drivers ?? 0),
        payments: Number(r.payments ?? 0),
        users: Number(r.users ?? 0),
      },
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json({ error: "Failed to load admin counts" }, { status: 500 });
  }
}
