import { NextResponse } from "next/server";
import { sql, desc } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { trips, tokens } from "@/db/schema";
import { requireApiSession } from "@/lib/session";
import { getISTDayBounds, getISTDateString } from "@/lib/ist";

export async function GET() {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const { start: todayStart, end: todayEnd, dateStr: todayIST } = getISTDayBounds();

    const [
      vehicleAgg,
      tripAgg,
      todayTripAgg,
      todayTokenAgg,
      paymentAgg,
      recentTripsRows,
      weeklyRaw,
    ] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM vehicles`),
      db.execute(sql`SELECT COUNT(*)::int AS total FROM trips`),
      db.execute(
        sql`SELECT COUNT(*)::int AS total FROM trips WHERE entry_at >= ${todayStart} AND entry_at < ${todayEnd}`
      ),
      db.execute(
        sql`SELECT
          COUNT(*) FILTER (WHERE token_type = 'LOAD')::int AS load_tokens,
          COUNT(*) FILTER (WHERE token_type = 'OUT')::int AS out_tokens
        FROM tokens
        WHERE created_at >= ${todayStart} AND created_at < ${todayEnd}`
      ),
      db.execute(
        sql`SELECT
          COALESCE(SUM(CASE WHEN payment_type = 'CASH' THEN paid_amount ELSE 0 END), 0)::float8 AS cash_received,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS credit_pending,
          COALESCE(SUM(CASE WHEN payment_type = 'CASH' AND created_at >= ${todayStart} AND created_at < ${todayEnd} THEN paid_amount ELSE 0 END), 0)::float8 AS today_cash,
          COALESCE(SUM(CASE WHEN payment_type = 'CREDIT' AND status != 'PAID' AND created_at >= ${todayStart} AND created_at < ${todayEnd} THEN (amount - paid_amount) ELSE 0 END), 0)::float8 AS today_credit_pending,
          COUNT(*) FILTER (WHERE payment_type = 'CREDIT' AND status != 'PAID')::int AS pending_credit_count
        FROM payments`
      ),
      db
        .select({
          id: trips.id,
          serialDisplay: trips.serialDisplay,
          vehicleId: trips.vehicleId,
          vehicleNumberFormatted: trips.vehicleNumberFormatted,
          driverName: trips.driverName,
          belongsTo: trips.belongsTo,
          tripNumber: trips.tripNumber,
          paymentType: trips.paymentType,
          amount: trips.amount,
          status: trips.status,
          entryAt: trips.entryAt,
        })
        .from(trips)
        .orderBy(desc(trips.entryAt))
        .limit(8),
      db.execute(
        sql`SELECT
          TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS entries,
          COUNT(*) FILTER (WHERE payment_type = 'CASH')::int AS cash_trips,
          COUNT(*) FILTER (WHERE payment_type = 'CREDIT')::int AS credit_trips
        FROM trips
        WHERE entry_at >= ${new Date(todayEnd.getTime() - 7 * 24 * 60 * 60 * 1000)}
          AND entry_at < ${todayEnd}
        GROUP BY 1
        ORDER BY 1 ASC`
      ),
    ]);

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

    // Build complete 7-day IST series
    const weeklyByDay = new Map<string, { entries: number; cashTrips: number; creditTrips: number }>();
    for (const r of weeklyRaw.rows) {
      weeklyByDay.set(String(r.day), {
        entries: Number(r.entries || 0),
        cashTrips: Number(r.cash_trips || 0),
        creditTrips: Number(r.credit_trips || 0),
      });
    }

    const weeklySeries = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000);
      const dayKey = getISTDateString(d);
      const data = weeklyByDay.get(dayKey) ?? { entries: 0, cashTrips: 0, creditTrips: 0 };
      weeklySeries.push({
        day: dayKey,
        label: new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          weekday: "short",
        }).format(d),
        ...data,
      });
    }

    return NextResponse.json({
      todayIST,
      kpis: {
        totalVehicles: Number(vehicleAgg.rows[0]?.total ?? 0),
        totalTrips: Number(tripAgg.rows[0]?.total ?? 0),
        todayEntries: Number(todayTripAgg.rows[0]?.total ?? 0),
        todayLoadTokens: Number(todayTokenAgg.rows[0]?.load_tokens ?? 0),
        todayOutTokens: Number(todayTokenAgg.rows[0]?.out_tokens ?? 0),
        cashCollection: Number(paymentAgg.rows[0]?.cash_received ?? 0),
        todayCashCollection: Number(paymentAgg.rows[0]?.today_cash ?? 0),
        creditPending: Number(paymentAgg.rows[0]?.credit_pending ?? 0),
        todayCreditPending: Number(paymentAgg.rows[0]?.today_credit_pending ?? 0),
        pendingCreditCount: Number(paymentAgg.rows[0]?.pending_credit_count ?? 0),
      },
      recentTrips: recentTripsRows.map((t) => ({
        ...t,
        amount: Number(t.amount),
        loadTokenNumber: tokensMap[t.id]?.load ?? null,
        outTokenNumber: tokensMap[t.id]?.out ?? null,
      })),
      weeklySeries,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
    return NextResponse.json({ error: "Failed to load dashboard metrics" }, { status: 500 });
  }
}
