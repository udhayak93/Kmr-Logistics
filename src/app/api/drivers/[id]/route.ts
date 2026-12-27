import { NextRequest, NextResponse } from "next/server";
import { eq, and, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { drivers, vehicles } from "@/db/schema";
import { requireAdminApiSession, requireFleetWriteApiSession } from "@/lib/session";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(drivers)
      .where(eq(drivers.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    const name = String(body.name ?? existing.name).trim();
    const mobile = String(body.mobile ?? existing.mobile).trim();
    if (!name || !mobile) {
      return NextResponse.json(
        { error: "Driver Name and Mobile Number cannot be empty." },
        { status: 400 }
      );
    }

    const nextAssignedVehicleId =
      body.assignedVehicleId !== undefined
        ? body.assignedVehicleId
          ? String(body.assignedVehicleId).trim()
          : null
        : existing.assignedVehicleId;

    const licenseNumber =
      body.licenseNumber !== undefined
        ? String(body.licenseNumber || "").trim().toUpperCase() || null
        : existing.licenseNumber;
    const notes =
      body.notes !== undefined ? String(body.notes || "").trim() || null : existing.notes;
    const isActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;

    const now = new Date();
    const result = await db.transaction(async (tx) => {
      if (nextAssignedVehicleId) {
        const [veh] = await tx
          .select()
          .from(vehicles)
          .where(eq(vehicles.id, nextAssignedVehicleId))
          .limit(1);
        if (!veh) {
          return { errorStatus: 404 as const, error: "Selected vehicle not found." };
        }
      }

      // If vehicle assignment changed away from previous vehicle, clear previous vehicle's currentDriverId
      if (
        existing.assignedVehicleId &&
        existing.assignedVehicleId !== nextAssignedVehicleId
      ) {
        await tx
          .update(vehicles)
          .set({
            currentDriverId: null,
            driverName: "Unassigned",
            contactDetails: "—",
            updatedAt: now,
          })
          .where(
            and(
              eq(vehicles.id, existing.assignedVehicleId),
              eq(vehicles.currentDriverId, id)
            )
          );
      }

      // If assigning to a vehicle, detach any other driver currently assigned to that vehicle
      if (nextAssignedVehicleId) {
        await tx
          .update(drivers)
          .set({ assignedVehicleId: null, updatedAt: now })
          .where(
            and(
              eq(drivers.assignedVehicleId, nextAssignedVehicleId),
              ne(drivers.id, id)
            )
          );
      }

      const [updated] = await tx
        .update(drivers)
        .set({
          name,
          mobile,
          licenseNumber,
          assignedVehicleId: nextAssignedVehicleId,
          isActive,
          notes,
          updatedAt: now,
        })
        .where(eq(drivers.id, id))
        .returning();

      // Update current vehicle master pointer & name/mobile (NEVER modifying historical trips)
      if (nextAssignedVehicleId) {
        await tx
          .update(vehicles)
          .set({
            currentDriverId: id,
            driverName: name,
            contactDetails: mobile,
            updatedAt: now,
          })
          .where(eq(vehicles.id, nextAssignedVehicleId));
      }

      return { ok: true as const, driver: updated };
    });

    if ("errorStatus" in result) {
      return NextResponse.json({ error: result.error }, { status: result.errorStatus });
    }

    return NextResponse.json({ driver: result.driver });
  } catch (error) {
    console.error("Driver PATCH error:", error);
    return NextResponse.json({ error: "Failed to update driver" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;

    const deleted = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(drivers).where(eq(drivers.id, id)).limit(1);
      if (!existing) return null;

      await tx
        .update(vehicles)
        .set({
          currentDriverId: null,
          driverName: "Unassigned",
          contactDetails: "—",
          updatedAt: new Date(),
        })
        .where(eq(vehicles.currentDriverId, id));

      // Historical trips preserve driver_name & driver_code_snapshot via ON DELETE SET NULL
      await tx.delete(drivers).where(eq(drivers.id, id));
      return existing;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Driver DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete driver" }, { status: 500 });
  }
}
