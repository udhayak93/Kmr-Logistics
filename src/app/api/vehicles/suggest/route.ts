import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const q = (req.nextUrl.searchParams.get("q") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const state = (req.nextUrl.searchParams.get("state") || "").trim().toUpperCase();

    if (!q || q.length < 1) {
      return NextResponse.json({ suggestions: [] });
    }

    const pattern = `%${q}%`;
    const suffixPattern = `%${q}`;

    const rows = await db.execute(sql`
      SELECT
        id,
        state_code,
        rto_code,
        series_code,
        last_four,
        vehicle_number_formatted,
        vehicle_number_normalized,
        driver_name,
        contact_details,
        belongs_to,
        customer_id,
        total_trips,
        last_visit_at
      FROM vehicles
      WHERE (
        last_four LIKE ${pattern}
        OR vehicle_number_normalized LIKE ${pattern}
      )
      ${state ? sql`AND state_code = ${state}` : sql``}
      ORDER BY
        CASE WHEN last_four = ${q} THEN 0
             WHEN last_four LIKE ${suffixPattern} THEN 1
             WHEN vehicle_number_normalized LIKE ${suffixPattern} THEN 2
             ELSE 3 END,
        total_trips DESC,
        last_visit_at DESC NULLS LAST
      LIMIT 25
    `);

    const suggestions = rows.rows.map((r) => ({
      id: String(r.id),
      stateCode: String(r.state_code),
      rtoCode: String(r.rto_code),
      seriesCode: String(r.series_code || ""),
      lastFour: String(r.last_four),
      vehicleNumberFormatted: String(r.vehicle_number_formatted),
      vehicleNumberNormalized: String(r.vehicle_number_normalized),
      driverName: String(r.driver_name),
      contactDetails: String(r.contact_details),
      belongsTo: String(r.belongs_to),
      customerId: r.customer_id ? String(r.customer_id) : null,
      totalTrips: Number(r.total_trips ?? 0),
      lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)).toISOString() : null,
    }));

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Vehicle suggest error:", error);
    return NextResponse.json({ error: "Failed to search vehicles" }, { status: 500 });
  }
}
