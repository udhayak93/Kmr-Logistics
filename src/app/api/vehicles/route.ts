import { NextRequest, NextResponse } from "next/server";
import { sql, eq, desc } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { vehicles, customers } from "@/db/schema";
import { requireApiSession, requireOperatorApiSession } from "@/lib/session";
import { buildVehicleParts, normalizeName, validateVehicleParts } from "@/lib/vehicle";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const q = (params.get("q") || "").trim();
    const state = (params.get("state") || "").trim().toUpperCase();
    const sortBy = params.get("sortBy") || "lastVisitAt";
    const sortDir = params.get("sortDir") === "asc" ? "asc" : "desc";
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(100, Math.max(5, parseInt(params.get("pageSize") || "20", 10)));
    const offset = (page - 1) * pageSize;

    const cleanQ = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const conditions = [];
    if (q) {
      const textPattern = `%${q}%`;
      const normPattern = `%${cleanQ || q.toUpperCase()}%`;
      conditions.push(
        sql`(
          vehicle_number_formatted ILIKE ${textPattern}
          OR vehicle_number_normalized LIKE ${normPattern}
          OR last_four LIKE ${normPattern}
          OR driver_name ILIKE ${textPattern}
          OR contact_details ILIKE ${textPattern}
          OR belongs_to ILIKE ${textPattern}
        )`
      );
    }
    if (state && state !== "ALL") {
      conditions.push(eq(vehicles.stateCode, state));
    }

    const whereClause =
      conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const orderColumn =
      sortBy === "totalTrips"
        ? vehicles.totalTrips
        : sortBy === "vehicleNumberFormatted"
          ? vehicles.vehicleNumberFormatted
          : sortBy === "createdAt"
            ? vehicles.createdAt
            : vehicles.lastVisitAt;

    const orderExpr =
      sortDir === "asc"
        ? sql`${orderColumn} ASC NULLS LAST`
        : sql`${orderColumn} DESC NULLS LAST`;

    const [countRes, items] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS total FROM vehicles WHERE ${whereClause}`),
      db
        .select()
        .from(vehicles)
        .where(whereClause)
        .orderBy(orderExpr, desc(vehicles.createdAt))
        .limit(pageSize)
        .offset(offset),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    console.error("Vehicles GET error:", error);
    return NextResponse.json({ error: "Failed to load vehicles" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireOperatorApiSession();
  if (!access.session) {
    return NextResponse.json(
      { error: access.status === 401 ? "Unauthorized" : "Forbidden" },
      { status: access.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const parts = buildVehicleParts({
      stateCode: String(body.stateCode || "TN"),
      rtoCode: String(body.rtoCode || ""),
      seriesCode: String(body.seriesCode || ""),
      lastFour: String(body.lastFour || ""),
    });

    const err = validateVehicleParts(parts);
    if (err) {
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const driverName = String(body.driverName || "").trim();
    const contactDetails = String(body.contactDetails || "").trim();
    const belongsTo = String(body.belongsTo || "").trim();

    if (!driverName || !contactDetails || !belongsTo) {
      return NextResponse.json(
        { error: "Driver Name, Contact Details, and Belongs To are required." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(vehicles)
        .where(eq(vehicles.vehicleNumberNormalized, parts.normalized))
        .limit(1);

      if (existing.length > 0) {
        return { duplicate: true, vehicle: existing[0] };
      }

      const normCustomer = normalizeName(belongsTo);
      const custRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.normalizedName, normCustomer))
        .limit(1);

      let customerId: string;
      if (custRows.length > 0) {
        customerId = custRows[0].id;
      } else {
        const [newCust] = await tx
          .insert(customers)
          .values({
            name: belongsTo,
            normalizedName: normCustomer,
            contactPhone: contactDetails,
            companyType: "COMPANY",
          })
          .returning();
        customerId = newCust.id;
      }

      const [created] = await tx
        .insert(vehicles)
        .values({
          stateCode: parts.stateCode,
          rtoCode: parts.rtoCode,
          seriesCode: parts.seriesCode,
          lastFour: parts.lastFour,
          vehicleNumberFormatted: parts.formatted,
          vehicleNumberNormalized: parts.normalized,
          driverName,
          contactDetails,
          belongsTo,
          customerId,
          totalTrips: 0,
        })
        .returning();

      return { duplicate: false, vehicle: created };
    });

    if (result.duplicate) {
      return NextResponse.json(
        {
          error: `Vehicle ${parts.formatted} is already registered.`,
          vehicle: result.vehicle,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ vehicle: result.vehicle }, { status: 201 });
  } catch (error) {
    console.error("Vehicles POST error:", error);
    return NextResponse.json({ error: "Failed to register vehicle" }, { status: 500 });
  }
}
