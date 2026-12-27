import { NextRequest, NextResponse } from "next/server";
import { sql, desc } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { trips, tokens } from "@/db/schema";
import { requireApiSession } from "@/lib/session";
import { getISTDateString, getISTDayBounds } from "@/lib/ist";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const todayDefault = getISTDateString();
    const rawDate = (params.get("date") || "").trim();
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayDefault;

    const rawMonth = (params.get("month") || "").trim();
    const targetMonth = /^\d{4}-\d{2}$/.test(rawMonth)
      ? rawMonth
      : targetDate.slice(0, 7);

    const ownerQ = (params.get("ownerQ") || "").trim();
    const vehicleQ = (params.get("vehicleQ") || "").trim();

    const { start: dayStart, end: dayEnd } = getISTDayBounds(targetDate);

    const cleanVehQ = vehicleQ.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const vehFilterConds = [sql`v.is_active = TRUE`];
    if (ownerQ) {
      const p = `%${ownerQ}%`;
      vehFilterConds.push(
        sql`(COALESCE(c.name, v.belongs_to) ILIKE ${p} OR COALESCE(c.owner_name, '') ILIKE ${p})`
      );
    }
    if (vehicleQ) {
      const p = `%${vehicleQ}%`;
      const normP = `%${cleanVehQ || vehicleQ.toUpperCase()}%`;
      vehFilterConds.push(
        sql`(v.vehicle_number_formatted ILIKE ${p} OR v.vehicle_number_normalized LIKE ${normP} OR v.last_four LIKE ${normP})`
      );
    }
    const vehWhere = sql.join(vehFilterConds, sql` AND `);

    const [
      ownerCountRes,
      vehicleFleetRows,
      todayTokenAgg,
      paymentAgg,
      recentTripsRows,
      weeklyRaw,
    ] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM customers WHERE is_active = TRUE`),
      db.execute(sql`
        SELECT
          v.id AS vehicle_id,
          v.vehicle_number_formatted,
          v.vehicle_type,
          v.customer_id AS owner_id,
          COALESCE(c.owner_code, '') AS owner_code,
          COALESCE(c.name, v.belongs_to) AS owner_company_name,
          COALESCE(c.owner_name, c.name, v.belongs_to) AS owner_name,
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
        WHERE ${vehWhere}
        ORDER BY COALESCE(dt.cnt, 0) DESC, COALESCE(c.name, v.belongs_to) ASC, v.vehicle_number_formatted ASC
      `),
      db.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE token_type = 'LOAD')::int AS load_tokens,
          COUNT(*) FILTER (WHERE token_type = 'OUT')::int AS out_tokens
        FROM tokens
        WHERE created_at >= ${dayStart} AND created_at < ${dayEnd}
      `),
      db.execute(sql`
        SELECT
          COALESCE(SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END), 0)::float8 AS cash_received,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS credit_pending,
          COUNT(*) FILTER (WHERE payment_type = 'CREDIT' AND status != 'PAID')::int AS pending_credit_count
        FROM payments
      `),
      db
        .select({
          id: trips.id,
          serialDisplay: trips.serialDisplay,
          vehicleId: trips.vehicleId,
          vehicleNumberFormatted: trips.vehicleNumberFormatted,
          driverName: trips.driverName,
          belongsTo: trips.belongsTo,
          startingLocation: trips.startingLocation,
          destination: trips.destination,
          tripDate: trips.tripDate,
          tripNumber: trips.tripNumber,
          paymentType: trips.paymentType,
          amount: trips.amount,
          status: trips.status,
          entryAt: trips.entryAt,
        })
        .from(trips)
        .orderBy(desc(trips.entryAt))
        .limit(10),
      db.execute(sql`
        SELECT
          COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) AS day,
          COUNT(*)::int AS entries
        FROM trips
        WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) >= ${getISTDateString(
          new Date(dayStart.getTime() - 6 * 24 * 60 * 60 * 1000)
        )}
          AND COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) <= ${targetDate}
        GROUP BY 1
        ORDER BY 1 ASC
      `),
    ]);

    const vehiclesSummary = vehicleFleetRows.rows.map((r) => {
      const dailyTrips = Number(r.daily_trips ?? 0);
      return {
        vehicleId: String(r.vehicle_id),
        vehicleNumber: String(r.vehicle_number_formatted),
        vehicleType: String(r.vehicle_type || "Lorry"),
        ownerId: r.owner_id ? String(r.owner_id) : null,
        ownerCode: String(r.owner_code || ""),
        ownerCompanyName: String(r.owner_company_name),
        ownerName: String(r.owner_name),
        driverName: String(r.driver_name),
        driverMobile: String(r.driver_mobile),
        dailyTripCount: dailyTrips,
        monthlyTripCount: Number(r.monthly_trips ?? 0),
        status: dailyTrips > 0 ? ("Running" as const) : ("Idle" as const),
      };
    });

    // Global totals (unfiltered) for KPI accuracy
    const [globalDailyRes, globalMonthlyRes, globalVehiclesRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(*)::int AS total_trips,
          COUNT(DISTINCT vehicle_id)::int AS running_vehicles
        FROM trips
        WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) = ${targetDate}
      `),
      db.execute(sql`
        SELECT COUNT(*)::int AS total_trips
        FROM trips
        WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) LIKE ${`${targetMonth}-%`}
      `),
      db.execute(sql`SELECT COUNT(*)::int AS total FROM vehicles WHERE is_active = TRUE`),
    ]);

    const totalRegisteredVehicles = Number(globalVehiclesRes.rows[0]?.total ?? 0);
    const todayRunningVehicles = Number(globalDailyRes.rows[0]?.running_vehicles ?? 0);
    const todayIdleVehicles = Math.max(0, totalRegisteredVehicles - todayRunningVehicles);
    const todayTotalTrips = Number(globalDailyRes.rows[0]?.total_trips ?? 0);
    const monthlyTotalTrips = Number(globalMonthlyRes.rows[0]?.total_trips ?? 0);

    const recentIds = recentTripsRows.map((t) => t.id);
    const tokensMap: Record<string, { load?: string; out?: string }> = {};
    if (recentIds.length > 0) {
      const tokenRows = await db
        .select({
          tripId: tokens.tripId,
          tokenType: tokens.tokenType,
          tokenNumber: tokens.tokenNumber,
        })
        .from(tokens)
        .where(sql`${tokens.tripId} IN (${sql.join(recentIds.map((id) => sql`${id}`), sql`, `)})`);

      for (const tk of tokenRows) {
        if (!tokensMap[tk.tripId]) tokensMap[tk.tripId] = {};
        if (tk.tokenType === "LOAD") tokensMap[tk.tripId].load = tk.tokenNumber;
        if (tk.tokenType === "OUT") tokensMap[tk.tripId].out = tk.tokenNumber;
      }
    }

    const weeklyMap = new Map<string, number>();
    for (const r of weeklyRaw.rows) {
      weeklyMap.set(String(r.day), Number(r.entries ?? 0));
    }
    const weeklySeries = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(dayStart.getTime() - i * 24 * 60 * 60 * 1000);
      const dayKey = getISTDateString(d);
      weeklySeries.push({
        day: dayKey,
        label: new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          weekday: "short",
        }).format(d),
        entries: weeklyMap.get(dayKey) ?? 0,
      });
    }

    return NextResponse.json({
      targetDate,
      targetMonth,
      kpis: {
        totalOwnerCompanies: Number(ownerCountRes.rows[0]?.total ?? 0),
        totalRegisteredVehicles,
        todayRunningVehicles,
        todayIdleVehicles,
        todayTotalTrips,
        monthlyTotalTrips,
        todayLoadTokens: Number(todayTokenAgg.rows[0]?.load_tokens ?? 0),
        todayOutTokens: Number(todayTokenAgg.rows[0]?.out_tokens ?? 0),
        cashCollection: Number(paymentAgg.rows[0]?.cash_received ?? 0),
        creditPending: Number(paymentAgg.rows[0]?.credit_pending ?? 0),
        pendingCreditCount: Number(paymentAgg.rows[0]?.pending_credit_count ?? 0),
      },
      vehicles: vehiclesSummary,
      recentTrips: recentTripsRows.map((t) => ({
        ...t,
        amount: Number(t.amount),
        loadTokenNumber: tokensMap[t.id]?.load ?? null,
        outTokenNumber: tokensMap[t.id]?.out ?? null,
      })),
      weeklySeries,
    });
  } catch (error) {
    console.error("Fleet dashboard API error:", error);
    return NextResponse.json({ error: "Failed to load fleet dashboard" }, { status: 500 });
  }
}
