import { NextRequest, NextResponse } from "next/server";
import { sql, eq, and } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { drivers, vehicles } from "@/db/schema";
import { requireApiSession, requireFleetWriteApiSession } from "@/lib/session";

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
    const status = (params.get("status") || "ALL").toUpperCase();
    const vehicleId = (params.get("vehicleId") || "").trim();
    const page = Math.max(1, parseInt(params.get("page") || "1", 10));
    const pageSize = Math.min(200, Math.max(5, parseInt(params.get("pageSize") || "25", 10)));
    const offset = (page - 1) * pageSize;

    const conditions = [];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        sql`(
          d.name ILIKE ${pattern}
          OR d.driver_code ILIKE ${pattern}
          OR d.mobile ILIKE ${pattern}
          OR COALESCE(d.license_number, '') ILIKE ${pattern}
          OR COALESCE(v.vehicle_number_formatted, '') ILIKE ${pattern}
          OR COALESCE(v.belongs_to, '') ILIKE ${pattern}
        )`
      );
    }
    if (status === "ACTIVE") {
      conditions.push(sql`d.is_active = TRUE`);
    } else if (status === "INACTIVE") {
      conditions.push(sql`d.is_active = FALSE`);
    }
    if (vehicleId) {
      conditions.push(sql`d.assigned_vehicle_id = ${vehicleId}`);
    }

    const whereSql = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`TRUE`;

    const [countRes, rowsRes] = await Promise.all([
      db.execute(sql`
        SELECT COUNT(*)::int AS total
        FROM drivers d
        LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id
        WHERE ${whereSql}
      `),
      db.execute(sql`
        SELECT
          d.*,
          v.vehicle_number_formatted AS assigned_vehicle_number,
          v.vehicle_type AS assigned_vehicle_type,
          v.belongs_to AS assigned_owner_company,
          COALESCE(tr.trip_count, 0)::int AS trip_count
        FROM drivers d
        LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id
        LEFT JOIN (
          SELECT driver_id, COUNT(*)::int AS trip_count
          FROM trips
          GROUP BY driver_id
        ) tr ON tr.driver_id = d.id
        WHERE ${whereSql}
        ORDER BY d.is_active DESC, d.name ASC
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);

    return NextResponse.json({
      items: rowsRes.rows.map((r) => ({
        id: String(r.id),
        driverCode: String(r.driver_code),
        name: String(r.name),
        mobile: String(r.mobile),
        licenseNumber: r.license_number ? String(r.license_number) : "",
        assignedVehicleId: r.assigned_vehicle_id ? String(r.assigned_vehicle_id) : null,
        assignedVehicleNumber: r.assigned_vehicle_number
          ? String(r.assigned_vehicle_number)
          : null,
        assignedVehicleType: r.assigned_vehicle_type ? String(r.assigned_vehicle_type) : null,
        assignedOwnerCompany: r.assigned_owner_company
          ? String(r.assigned_owner_company)
          : null,
        tripCount: Number(r.trip_count ?? 0),
        isActive: r.is_active !== false,
        notes: r.notes ? String(r.notes) : "",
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
    console.error("Drivers GET error:", error);
    return NextResponse.json({ error: "Failed to load drivers" }, { status: 500 });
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

    const name = String(body.name || "").trim();
    const mobile = String(body.mobile || "").trim();
    const licenseNumber = body.licenseNumber
      ? String(body.licenseNumber).trim().toUpperCase() || null
      : null;
    const assignedVehicleId = body.assignedVehicleId
      ? String(body.assignedVehicleId).trim() || null
      : null;
    const notes = body.notes ? String(body.notes).trim() || null : null;

    if (!name || !mobile) {
      return NextResponse.json(
        { error: "Driver Name and Driver Mobile Number are required." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      if (assignedVehicleId) {
        const [veh] = await tx
          .select()
          .from(vehicles)
          .where(eq(vehicles.id, assignedVehicleId))
          .limit(1);
        if (!veh) {
          return { errorStatus: 404 as const, error: "Selected vehicle not found." };
        }
      }

      const seqRes = await tx.execute(sql`SELECT nextval('driver_code_seq')::int AS seq`);
      const driverCode = `DRV-${String(Number(seqRes.rows[0].seq)).padStart(4, "0")}`;

      if (assignedVehicleId) {
        // Clear any existing primary driver assigned to that vehicle cleanly
        await tx
          .update(drivers)
          .set({ assignedVehicleId: null, updatedAt: new Date() })
          .where(eq(drivers.assignedVehicleId, assignedVehicleId));
      }

      const [created] = await tx
        .insert(drivers)
        .values({
          driverCode,
          name,
          mobile,
          licenseNumber,
          assignedVehicleId,
          isActive: body.isActive !== false,
          notes,
        })
        .returning();

      if (assignedVehicleId) {
        // Update current vehicle assignment ONLY (historical trip records keep their original driver snapshots)
        await tx
          .update(vehicles)
          .set({
            currentDriverId: created.id,
            driverName: name,
            contactDetails: mobile,
            updatedAt: new Date(),
          })
          .where(and(eq(vehicles.id, assignedVehicleId)));
      }

      return { ok: true as const, driver: created };
    });

    if ("errorStatus" in result) {
      return NextResponse.json({ error: result.error }, { status: result.errorStatus });
    }

    return NextResponse.json({ driver: result.driver }, { status: 201 });
  } catch (error) {
    console.error("Drivers POST error:", error);
    return NextResponse.json({ error: "Failed to register driver" }, { status: 500 });
  }
}
