import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";
import { getISTDateString } from "@/lib/ist";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const todayStr = getISTDateString();

    const rawDate = (params.get("date") || "").trim();
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr;
    const rawMonth = (params.get("month") || "").trim();
    const targetMonth = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : targetDate.slice(0, 7);

    const q = (params.get("q") || "").trim();
    const customerId = (params.get("customerId") || "").trim();
    const statusFilter = (params.get("status") || "ALL").toUpperCase();

    const conditions = [];
    if (q) {
      const p = `%${q}%`;
      const norm = `%${q.toUpperCase().replace(/[^A-Z0-9]/g, "") || q.toUpperCase()}%`;
      conditions.push(
        sql`(
          v.vehicle_number_formatted ILIKE ${p}
          OR v.vehicle_number_normalized LIKE ${norm}
          OR COALESCE(c.name, v.belongs_to) ILIKE ${p}
          OR COALESCE(c.owner_name, '') ILIKE ${p}
          OR COALESCE(d.name, v.driver_name) ILIKE ${p}
        )`
      );
    }
    if (customerId && customerId !== "ALL") {
      conditions.push(sql`v.customer_id = ${customerId}`);
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const rowsRes = await db.execute(sql`
      SELECT
        v.id AS vehicle_id,
        v.vehicle_number_formatted,
        v.vehicle_type,
        v.is_active,
        v.total_trips AS lifetime_trips,
        v.last_visit_at,
        v.customer_id AS owner_id,
        COALESCE(c.owner_code, '') AS owner_code,
        COALESCE(c.name, v.belongs_to) AS owner_company_name,
        COALESCE(c.owner_name, c.name, v.belongs_to) AS owner_name,
        COALESCE(d.id::text, '') AS driver_id,
        COALESCE(d.driver_code, '') AS driver_code,
        COALESCE(d.name, v.driver_name) AS driver_name,
        COALESCE(d.mobile, v.contact_details) AS driver_mobile,
        COALESCE(dt.cnt, 0)::int AS daily_trips,
        COALESCE(mt.cnt, 0)::int AS monthly_trips
      FROM vehicles v
      LEFT JOIN customers c ON c.id = v.customer_id
      LEFT JOIN drivers d ON d.id = v.current_driver_id
      LEFT JOIN (
        SELECT vehicle_id, COUNT(*)::int AS cnt
        FROM trips
        WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) = ${targetDate}
        GROUP BY vehicle_id
      ) dt ON dt.vehicle_id = v.id
      LEFT JOIN (
        SELECT vehicle_id, COUNT(*)::int AS cnt
        FROM trips
        WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) LIKE ${`${targetMonth}-%`}
        GROUP BY vehicle_id
      ) mt ON mt.vehicle_id = v.id
      WHERE ${whereSql}
      ORDER BY COALESCE(dt.cnt, 0) DESC, COALESCE(mt.cnt, 0) DESC, v.vehicle_number_formatted ASC
    `);

    const allRows = rowsRes.rows
      .map((r) => {
        const dailyTripCount = Number(r.daily_trips ?? 0);
        const monthlyTripCount = Number(r.monthly_trips ?? 0);
        const status: "Running" | "Idle" = dailyTripCount > 0 ? "Running" : "Idle";
        return {
          vehicleId: String(r.vehicle_id),
          vehicleNumber: String(r.vehicle_number_formatted),
          vehicleType: String(r.vehicle_type || "Lorry"),
          isActive: r.is_active !== false,
          ownerId: r.owner_id ? String(r.owner_id) : null,
          ownerCode: String(r.owner_code || ""),
          ownerCompanyName: String(r.owner_company_name),
          ownerName: String(r.owner_name),
          driverId: r.driver_id ? String(r.driver_id) : null,
          driverCode: String(r.driver_code || ""),
          driverName: String(r.driver_name || "Unassigned"),
          driverMobile: String(r.driver_mobile || "—"),
          dailyTripCount,
          monthlyTripCount,
          lifetimeTrips: Number(r.lifetime_trips ?? 0),
          status,
          lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)).toISOString() : null,
        };
      })
      .filter((row) => {
        if (statusFilter === "RUNNING") return row.status === "Running";
        if (statusFilter === "IDLE") return row.status === "Idle";
        return true;
      });

    return NextResponse.json({
      date: targetDate,
      month: targetMonth,
      rows: allRows,
      summary: {
        totalVehicles: allRows.length,
        runningVehicles: allRows.filter((r) => r.status === "Running").length,
        idleVehicles: allRows.filter((r) => r.status === "Idle").length,
        totalDailyTrips: allRows.reduce((s, r) => s + r.dailyTripCount, 0),
        totalMonthlyTrips: allRows.reduce((s, r) => s + r.monthlyTripCount, 0),
      },
    });
  } catch (error) {
    console.error("Vehicle-wise Report error:", error);
    return NextResponse.json({ error: "Failed to load vehicle-wise report" }, { status: 500 });
  }
}
