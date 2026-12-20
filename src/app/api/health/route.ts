import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";

export async function GET() {
  try {
    await ensureDatabaseReady();
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ status: "ok", service: "kmr-logistics-crm" });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      { status: "error", message: "Database connection failed" },
      { status: 500 }
    );
  }
}
