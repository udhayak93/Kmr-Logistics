import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { appSettings, registrationStates } from "@/db/schema";
import { requireAdminApiSession } from "@/lib/session";

export async function PATCH(
  req: NextRequest,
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
    const body = await req.json();

    const [existing] = await db
      .select()
      .from(registrationStates)
      .where(eq(registrationStates.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "State not found" }, { status: 404 });
    }

    const nextCode =
      body.code !== undefined
        ? String(body.code)
            .toUpperCase()
            .replace(/[^A-Z]/g, "")
            .slice(0, 3)
        : existing.code;
    const nextName =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    const nextActive =
      body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive;
    const nextOrder =
      body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
        ? Number(body.sortOrder)
        : existing.sortOrder;

    if (nextCode.length < 2 || !nextName) {
      return NextResponse.json(
        { error: "Valid 2–3 letter state code and name are required." },
        { status: 400 }
      );
    }

    if (nextCode !== existing.code) {
      const conflict = await db
        .select({ id: registrationStates.id })
        .from(registrationStates)
        .where(eq(registrationStates.code, nextCode))
        .limit(1);
      if (conflict.length > 0) {
        return NextResponse.json(
          { error: `State code "${nextCode}" already exists.` },
          { status: 409 }
        );
      }
    }

    const [settings] = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, 1))
      .limit(1);

    const isDefaultState = settings?.defaultStatePrefix === existing.code;
    if (isDefaultState && !nextActive) {
      return NextResponse.json(
        {
          error:
            "Cannot deactivate the Default Registration State. Change the Default Registration State first.",
        },
        { status: 400 }
      );
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(registrationStates)
        .set({
          code: nextCode,
          name: nextName,
          isActive: nextActive,
          sortOrder: nextOrder,
          updatedAt: new Date(),
        })
        .where(eq(registrationStates.id, id))
        .returning();

      if (isDefaultState && nextCode !== existing.code) {
        await tx
          .update(appSettings)
          .set({ defaultStatePrefix: nextCode, updatedAt: new Date() })
          .where(eq(appSettings.id, 1));
      }

      if (body.setAsDefault === true) {
        if (!nextActive) {
          throw new Error("Default registration state must be active.");
        }
        await tx
          .update(appSettings)
          .set({ defaultStatePrefix: nextCode, updatedAt: new Date() })
          .where(eq(appSettings.id, 1));
      }

      return row;
    });

    return NextResponse.json({ state: updated });
  } catch (error) {
    console.error("Admin state PATCH error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update state" },
      { status: 500 }
    );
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

    const [existing] = await db
      .select()
      .from(registrationStates)
      .where(eq(registrationStates.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "State not found" }, { status: 404 });
    }

    const [settings] = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.id, 1))
      .limit(1);

    if (settings?.defaultStatePrefix === existing.code) {
      return NextResponse.json(
        { error: "Cannot delete the Default Registration State." },
        { status: 400 }
      );
    }

    await db.delete(registrationStates).where(eq(registrationStates.id, id));
    return NextResponse.json({ ok: true, deletedId: id });
  } catch (error) {
    console.error("Admin state DELETE error:", error);
    return NextResponse.json({ error: "Failed to delete state" }, { status: 500 });
  }
}
