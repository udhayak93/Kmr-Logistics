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
    const raw = (req.nextUrl.searchParams.get("q") || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const state = (req.nextUrl.searchParams.get("state") || "").trim().toUpperCase();

    if (!raw || raw.length < 2) {
      return NextResponse.json({ suggestions: [] });
    }

    // Extract trailing 2-4 digits (handles "4567", "TN4567", "TNTN45", or full "TN20AB4567")
    const stateAndDigits = raw.match(/^([A-Z]{2,4})(\d{2,4})$/);
    const trailingDigits = raw.match(/(\d{2,4})$/);
    const digitsOnly = /^\d{2,4}$/.test(raw)
      ? raw
      : stateAndDigits
        ? stateAndDigits[2]
        : trailingDigits
          ? trailingDigits[1]
          : "";
    const preferredState = state || (stateAndDigits ? stateAndDigits[1].slice(0, 2) : "");

    const normPattern = `%${raw}%`;
    const digitPattern = digitsOnly ? `%${digitsOnly}%` : normPattern;
    const digitSuffix = digitsOnly ? `%${digitsOnly}` : `%${raw}`;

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
        vehicle_number_normalized LIKE ${normPattern}
        ${digitsOnly ? sql`OR last_four LIKE ${digitPattern}` : sql``}
      )
      ORDER BY
        CASE
          WHEN vehicle_number_normalized = ${raw} THEN 0
          WHEN ${preferredState !== ""} AND state_code = ${preferredState} AND last_four = ${digitsOnly || raw} THEN 1
          WHEN last_four = ${digitsOnly || raw} THEN 2
          WHEN last_four LIKE ${digitSuffix} THEN 3
          WHEN vehicle_number_normalized LIKE ${digitSuffix} THEN 4
          ELSE 5
        END,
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
