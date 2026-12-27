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
        v.id,
        v.state_code,
        v.rto_code,
        v.series_code,
        v.last_four,
        v.vehicle_number_formatted,
        v.vehicle_number_normalized,
        v.vehicle_type,
        v.is_active,
        v.driver_name,
        v.contact_details,
        v.belongs_to,
        v.customer_id,
        v.current_driver_id,
        v.total_trips,
        v.last_visit_at,
        c.owner_code,
        c.name AS owner_company_name,
        c.owner_name,
        c.contact_phone AS owner_mobile,
        c.is_active AS owner_is_active,
        d.driver_code,
        d.name AS assigned_driver_name,
        d.mobile AS assigned_driver_mobile,
        d.license_number AS assigned_driver_license
      FROM vehicles v
      LEFT JOIN customers c ON c.id = v.customer_id
      LEFT JOIN drivers d ON d.id = v.current_driver_id
      WHERE (
        v.vehicle_number_normalized LIKE ${normPattern}
        ${digitsOnly ? sql`OR v.last_four LIKE ${digitPattern}` : sql``}
      )
      ORDER BY
        CASE
          WHEN v.vehicle_number_normalized = ${raw} THEN 0
          WHEN ${preferredState !== ""} AND v.state_code = ${preferredState} AND v.last_four = ${digitsOnly || raw} THEN 1
          WHEN v.last_four = ${digitsOnly || raw} THEN 2
          WHEN v.last_four LIKE ${digitSuffix} THEN 3
          WHEN v.vehicle_number_normalized LIKE ${digitSuffix} THEN 4
          ELSE 5
        END,
        v.total_trips DESC,
        v.last_visit_at DESC NULLS LAST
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
      vehicleType: String(r.vehicle_type || "Lorry"),
      isActive: r.is_active !== false,
      customerId: r.customer_id ? String(r.customer_id) : null,
      ownerCode: r.owner_code ? String(r.owner_code) : "",
      ownerCompanyName: r.owner_company_name
        ? String(r.owner_company_name)
        : String(r.belongs_to),
      ownerName: r.owner_name ? String(r.owner_name) : String(r.belongs_to),
      ownerMobile: r.owner_mobile ? String(r.owner_mobile) : "",
      ownerIsActive: r.owner_is_active !== false,
      belongsTo: r.owner_company_name ? String(r.owner_company_name) : String(r.belongs_to),
      driverId: r.current_driver_id ? String(r.current_driver_id) : null,
      driverCode: r.driver_code ? String(r.driver_code) : "",
      driverName: r.assigned_driver_name
        ? String(r.assigned_driver_name)
        : String(r.driver_name),
      driverMobile: r.assigned_driver_mobile
        ? String(r.assigned_driver_mobile)
        : String(r.contact_details),
      driverLicenseNumber: r.assigned_driver_license
        ? String(r.assigned_driver_license)
        : "",
      contactDetails: r.assigned_driver_mobile
        ? String(r.assigned_driver_mobile)
        : String(r.contact_details),
      totalTrips: Number(r.total_trips ?? 0),
      lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)).toISOString() : null,
    }));

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Vehicle suggest error:", error);
    return NextResponse.json({ error: "Failed to search vehicles" }, { status: 500 });
  }
}
