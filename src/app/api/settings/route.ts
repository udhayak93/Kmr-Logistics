import { NextRequest, NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { appSettings, registrationStates } from "@/db/schema";
import { requireAdminApiSession, requireApiSession } from "@/lib/session";

export async function GET() {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const [row] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);

    return NextResponse.json({
      settings: row
        ? {
            ...row,
            defaultCashAmount: Number(row.defaultCashAmount),
            defaultCreditAmount: Number(row.defaultCreditAmount),
          }
        : null,
    });
  } catch (error) {
    console.error("Settings GET error:", error);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAdminApiSession();
  if (!guard.session) {
    return NextResponse.json(
      {
        error:
          guard.status === 401
            ? "Unauthorized"
            : "Forbidden: Only Administrators can update application settings.",
      },
      { status: guard.status }
    );
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const body = await req.json();

    const defaultStatePrefix =
      String(body.defaultStatePrefix || "TN")
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 3) || "TN";

    const [validState] = await db
      .select({ code: registrationStates.code })
      .from(registrationStates)
      .where(
        and(
          eq(registrationStates.code, defaultStatePrefix),
          eq(registrationStates.isActive, true)
        )
      )
      .limit(1);

    if (!validState) {
      return NextResponse.json(
        { error: `State "${defaultStatePrefix}" is not an active registration state.` },
        { status: 400 }
      );
    }

    const defaultCashAmount = Math.max(0, Number(body.defaultCashAmount ?? 0)).toFixed(2);
    const defaultCreditAmount = Math.max(0, Number(body.defaultCreditAmount ?? 0)).toFixed(2);
    const tokenFooterText =
      String(body.tokenFooterText || "").trim() ||
      "Authorized Gate Pass • KMR LOGISTICS, Uthukottai";

    const [updated] = await db
      .update(appSettings)
      .set({
        defaultStatePrefix,
        defaultCashAmount,
        defaultCreditAmount,
        tokenFooterText,
        updatedAt: new Date(),
      })
      .where(eq(appSettings.id, 1))
      .returning();

    return NextResponse.json({
      settings: {
        ...updated,
        defaultCashAmount: Number(updated.defaultCashAmount),
        defaultCreditAmount: Number(updated.defaultCreditAmount),
      },
    });
  } catch (error) {
    console.error("Settings PATCH error:", error);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
