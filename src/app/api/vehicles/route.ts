import { NextRequest, NextResponse } from "next/server";
import { sql, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { vehicles, customers, drivers } from "@/db/schema";
import { requireApiSession, requireFleetWriteApiSession } from "@/lib/session";
import { buildVehicleParts, validateVehicleParts } from "@/lib/vehicle";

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
    const customerId = (params.get("customerId") || "").trim();
    const status = (params.get("status") || "ALL").toUpperCase();
    const sortBy = params.get("sortBy") || "lastVisitAt";
    const sortDir = params.get("sortDir") === "asc" ? "asc" : "desc";
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(200, Math.max(5, parseInt(params.get("pageSize") || "25", 10)));
    const offset = (page - 1) * pageSize;

    const cleanQ = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const conditions = [];
    if (q) {
      const textPattern = `%${q}%`;
      const normPattern = `%${cleanQ || q.toUpperCase()}%`;
      conditions.push(
        sql`(
          v.vehicle_number_formatted ILIKE ${textPattern}
          OR v.vehicle_number_normalized LIKE ${normPattern}
          OR v.last_four LIKE ${normPattern}
          OR v.vehicle_type ILIKE ${textPattern}
          OR COALESCE(d.name, v.driver_name) ILIKE ${textPattern}
          OR COALESCE(d.mobile, v.contact_details) ILIKE ${textPattern}
          OR COALESCE(c.name, v.belongs_to) ILIKE ${textPattern}
          OR COALESCE(c.owner_name, '') ILIKE ${textPattern}
          OR COALESCE(c.owner_code, '') ILIKE ${textPattern}
        )`
      );
    }
    if (state && state !== "ALL") {
      conditions.push(sql`v.state_code = ${state}`);
    }
    if (customerId && customerId !== "ALL") {
      conditions.push(sql`v.customer_id = ${customerId}`);
    }
    if (status === "ACTIVE") {
      conditions.push(sql`v.is_active = TRUE`);
    } else if (status === "INACTIVE") {
      conditions.push(sql`v.is_active = FALSE`);
    }

    const whereClause =
      conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const orderSql =
      sortBy === "totalTrips"
        ? sortDir === "asc"
          ? sql`v.total_trips ASC NULLS LAST`
          : sql`v.total_trips DESC NULLS LAST`
        : sortBy === "vehicleNumberFormatted"
          ? sortDir === "asc"
            ? sql`v.vehicle_number_formatted ASC`
            : sql`v.vehicle_number_formatted DESC`
          : sortBy === "createdAt"
            ? sortDir === "asc"
              ? sql`v.created_at ASC`
              : sql`v.created_at DESC`
            : sortDir === "asc"
              ? sql`v.last_visit_at ASC NULLS LAST, v.created_at DESC`
              : sql`v.last_visit_at DESC NULLS LAST, v.created_at DESC`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`
        SELECT COUNT(*)::int AS total
        FROM vehicles v
        LEFT JOIN customers c ON c.id = v.customer_id
        LEFT JOIN drivers d ON d.id = v.current_driver_id
        WHERE ${whereClause}
      `),
      db.execute(sql`
        SELECT
          v.*,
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
        WHERE ${whereClause}
        ORDER BY ${orderSql}
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      items: rowsRes.rows.map((r) => ({
        id: String(r.id),
        stateCode: String(r.state_code),
        rtoCode: String(r.rto_code),
        seriesCode: String(r.series_code || ""),
        lastFour: String(r.last_four),
        vehicleNumberFormatted: String(r.vehicle_number_formatted),
        vehicleNumberNormalized: String(r.vehicle_number_normalized),
        vehicleType: String(r.vehicle_type || "Lorry"),
        capacityTons: r.capacity_tons ? String(r.capacity_tons) : "",
        notes: r.notes ? String(r.notes) : "",
        isActive: r.is_active !== false,
        customerId: r.customer_id ? String(r.customer_id) : null,
        ownerCode: r.owner_code ? String(r.owner_code) : "",
        ownerCompanyName: r.owner_company_name ? String(r.owner_company_name) : String(r.belongs_to),
        ownerName: r.owner_name ? String(r.owner_name) : String(r.belongs_to),
        ownerMobile: r.owner_mobile ? String(r.owner_mobile) : "",
        ownerIsActive: r.owner_is_active !== false,
        belongsTo: r.owner_company_name ? String(r.owner_company_name) : String(r.belongs_to),
        currentDriverId: r.current_driver_id ? String(r.current_driver_id) : null,
        driverCode: r.driver_code ? String(r.driver_code) : "",
        driverName: r.assigned_driver_name ? String(r.assigned_driver_name) : String(r.driver_name),
        contactDetails: r.assigned_driver_mobile
          ? String(r.assigned_driver_mobile)
          : String(r.contact_details),
        driverLicenseNumber: r.assigned_driver_license ? String(r.assigned_driver_license) : "",
        totalTrips: Number(r.total_trips ?? 0),
        lastVisitAt: r.last_visit_at ? new Date(String(r.last_visit_at)).toISOString() : null,
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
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
  const guard = await requireFleetWriteApiSession();
  if (!guard.session) {
    return NextResponse.json(
      { error: guard.status === 401 ? "Unauthorized" : "Forbidden: Write permission required" },
      { status: guard.status }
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

    const customerId = String(body.customerId || "").trim();
    const vehicleType = String(body.vehicleType || "Lorry").trim() || "Lorry";
    const capacityTons = body.capacityTons ? String(body.capacityTons).trim() || null : null;
    const notes = body.notes ? String(body.notes).trim() || null : null;
    const requestedDriverId = body.driverId ? String(body.driverId).trim() : null;
    const inlineDriverName = String(body.driverName || "").trim();
    const inlineContactDetails = String(body.contactDetails || "").trim();

    if (!customerId) {
      return NextResponse.json(
        { error: "Owner / Transport Company must be selected from Owner Master." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      // Strictly verify selected Owner exists and is active (Staff cannot create new Owners)
      const [owner] = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, customerId))
        .limit(1);

      if (!owner) {
        return { errorStatus: 404 as const, error: "Selected Owner does not exist." };
      }
      if (!owner.isActive) {
        return {
          errorStatus: 400 as const,
          error: `Owner "${owner.name}" is inactive and cannot receive new vehicles.`,
        };
      }

      const existing = await tx
        .select()
        .from(vehicles)
        .where(eq(vehicles.vehicleNumberNormalized, parts.normalized))
        .limit(1);

      if (existing.length > 0) {
        return {
          duplicate: true as const,
          errorStatus: 409 as const,
          error: `Vehicle ${parts.formatted} is already registered.`,
          vehicle: existing[0],
        };
      }

      let resolvedDriverId: string | null = null;
      let resolvedDriverName = inlineDriverName || "Unassigned";
      let resolvedDriverMobile = inlineContactDetails || "—";

      if (requestedDriverId) {
        const [drv] = await tx
          .select()
          .from(drivers)
          .where(eq(drivers.id, requestedDriverId))
          .limit(1);
        if (!drv) {
          return { errorStatus: 404 as const, error: "Selected driver not found." };
        }
        resolvedDriverId = drv.id;
        resolvedDriverName = drv.name;
        resolvedDriverMobile = drv.mobile;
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
          vehicleType,
          capacityTons,
          notes,
          currentDriverId: resolvedDriverId,
          driverName: resolvedDriverName,
          contactDetails: resolvedDriverMobile,
          belongsTo: owner.name,
          customerId: owner.id,
          isActive: true,
          totalTrips: 0,
        })
        .returning();

      // If an existing driver was selected, update their assigned vehicle cleanly
      if (resolvedDriverId) {
        // Clear old vehicle pointer if that driver was previously assigned elsewhere
        const [drv] = await tx
          .select()
          .from(drivers)
          .where(eq(drivers.id, resolvedDriverId))
          .limit(1);
        if (drv?.assignedVehicleId && drv.assignedVehicleId !== created.id) {
          await tx
            .update(vehicles)
            .set({ currentDriverId: null, updatedAt: new Date() })
            .where(eq(vehicles.id, drv.assignedVehicleId));
        }
        await tx
          .update(drivers)
          .set({ assignedVehicleId: created.id, updatedAt: new Date() })
          .where(eq(drivers.id, resolvedDriverId));
      } else if (inlineDriverName && inlineContactDetails) {
        // Create linked driver master entry cleanly when inline driver provided during registration
        const seqRes = await tx.execute(sql`SELECT nextval('driver_code_seq')::int AS seq`);
        const driverCode = `DRV-${String(Number(seqRes.rows[0].seq)).padStart(4, "0")}`;
        const [newDrv] = await tx
          .insert(drivers)
          .values({
            driverCode,
            name: inlineDriverName,
            mobile: inlineContactDetails,
            assignedVehicleId: created.id,
            isActive: true,
          })
          .returning();
        await tx
          .update(vehicles)
          .set({ currentDriverId: newDrv.id })
          .where(eq(vehicles.id, created.id));
        created.currentDriverId = newDrv.id;
      }

      return { ok: true as const, vehicle: created };
    });

    if ("errorStatus" in result) {
      return NextResponse.json(
        { error: result.error, vehicle: "vehicle" in result ? result.vehicle : undefined },
        { status: result.errorStatus }
      );
    }

    return NextResponse.json({ vehicle: result.vehicle }, { status: 201 });
  } catch (error) {
    console.error("Vehicles POST error:", error);
    return NextResponse.json({ error: "Failed to register vehicle" }, { status: 500 });
  }
}
