import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { appSettings, registrationStates } from "@/db/schema";
import { requireApiSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const role = (session.user as { role?: string }).role || "operator";
    const includeInactive =
      req.nextUrl.searchParams.get("includeInactive") === "true" && role === "admin";

    const [statesRows, settingsRows] = await Promise.all([
      includeInactive
        ? db
            .select()
            .from(registrationStates)
            .orderBy(asc(registrationStates.sortOrder), asc(registrationStates.code))
        : db
            .select()
            .from(registrationStates)
            .where(eq(registrationStates.isActive, true))
            .orderBy(asc(registrationStates.sortOrder), asc(registrationStates.code)),
      db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
    ]);

    const defaultStatePrefix = settingsRows[0]?.defaultStatePrefix || "TN";

    return NextResponse.json({
      states: statesRows,
      defaultStatePrefix,
    });
  } catch (error) {
    console.error("States GET error:", error);
    return NextResponse.json({ error: "Failed to load registration states" }, { status: 500 });
  }
}
