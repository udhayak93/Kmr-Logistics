import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureDatabaseReady } from "@/db/bootstrap";
import { requireApiSession } from "@/lib/session";
import { getISTDateString } from "@/lib/ist";

export interface OwnerVehicleReportRow {
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  driverCode: string;
  tripCount: number;
  status: "Running" | "Idle";
}

export interface OwnerReportSection {
  ownerId: string | null;
  ownerCode: string;
  ownerCompanyName: string;
  ownerName: string;
  ownerMobile: string;
  isActive: boolean;
  vehicles: OwnerVehicleReportRow[];
  summary: {
    totalRegisteredVehicles: number;
    vehiclesOperated: number;
    idleVehicles: number;
    totalTrips: number;
  };
}

export async function GET(req: NextRequest) {
  const session = await requireApiSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const params = req.nextUrl.searchParams;
    const rawDate = (params.get("date") || "").trim();
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : getISTDateString();
    const ownerQ = (params.get("ownerQ") || params.get("q") || "").trim().toLowerCase();
    const vehicleQ = (params.get("vehicleQ") || params.get("q") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

    const [ownersRes, vehiclesRes] = await Promise.all([
      db.execute(sql`
        SELECT id, owner_code, name, owner_name, contact_phone, is_active
        FROM customers
        ORDER BY is_active DESC, name ASC
      `),
      db.execute(sql`
        SELECT
          v.id AS vehicle_id,
          v.customer_id,
          v.vehicle_number_formatted,
          v.vehicle_number_normalized,
          v.vehicle_type,
          v.belongs_to,
          v.is_active AS vehicle_is_active,
          COALESCE(d.name, v.driver_name) AS driver_name,
          COALESCE(d.driver_code, '') AS driver_code,
          COALESCE(tr.trip_count, 0)::int AS trip_count
        FROM vehicles v
        LEFT JOIN drivers d ON d.id = v.current_driver_id
        LEFT JOIN (
          SELECT vehicle_id, COUNT(*)::int AS trip_count
          FROM trips
          WHERE COALESCE(trip_date, TO_CHAR(entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')) = ${targetDate}
          GROUP BY vehicle_id
        ) tr ON tr.vehicle_id = v.id
        ORDER BY v.vehicle_number_formatted ASC
      `),
    ]);

    const sectionMap = new Map<string, OwnerReportSection>();

    for (const o of ownersRes.rows) {
      const id = String(o.id);
      sectionMap.set(id, {
        ownerId: id,
        ownerCode: o.owner_code ? String(o.owner_code) : "",
        ownerCompanyName: String(o.name),
        ownerName: o.owner_name ? String(o.owner_name) : String(o.name),
        ownerMobile: o.contact_phone ? String(o.contact_phone) : "",
        isActive: o.is_active !== false,
        vehicles: [],
        summary: {
          totalRegisteredVehicles: 0,
          vehiclesOperated: 0,
          idleVehicles: 0,
          totalTrips: 0,
        },
      });
    }

    for (const v of vehiclesRes.rows) {
      const customerId = v.customer_id ? String(v.customer_id) : "UNASSIGNED";
      if (!sectionMap.has(customerId)) {
        sectionMap.set(customerId, {
          ownerId: null,
          ownerCode: "",
          ownerCompanyName: v.belongs_to ? String(v.belongs_to) : "Unassigned Owner",
          ownerName: v.belongs_to ? String(v.belongs_to) : "Unassigned Owner",
          ownerMobile: "",
          isActive: true,
          vehicles: [],
          summary: {
            totalRegisteredVehicles: 0,
            vehiclesOperated: 0,
            idleVehicles: 0,
            totalTrips: 0,
          },
        });
      }

      const section = sectionMap.get(customerId)!;
      const tripCount = Number(v.trip_count ?? 0);
      const vehFormatted = String(v.vehicle_number_formatted);
      const vehNorm = String(v.vehicle_number_normalized);

      // Apply search filters cleanly
      const ownerMatches =
        !ownerQ ||
        section.ownerCompanyName.toLowerCase().includes(ownerQ) ||
        section.ownerName.toLowerCase().includes(ownerQ) ||
        section.ownerCode.toLowerCase().includes(ownerQ);
      const vehicleMatches =
        !vehicleQ ||
        vehNorm.includes(vehicleQ) ||
        vehFormatted.toUpperCase().includes(vehicleQ);

      // If a unified query `q` was passed, match either owner name OR vehicle number
      const unifiedQ = (params.get("q") || "").trim();
      if (unifiedQ) {
        if (!ownerMatches && !vehicleMatches) continue;
      } else {
        if (!ownerMatches || !vehicleMatches) continue;
      }

      section.vehicles.push({
        vehicleId: String(v.vehicle_id),
        vehicleNumber: vehFormatted,
        vehicleType: String(v.vehicle_type || "Lorry"),
        driverName: String(v.driver_name || "Unassigned"),
        driverCode: String(v.driver_code || ""),
        tripCount,
        status: tripCount > 0 ? "Running" : "Idle",
      });
    }

    const companies: OwnerReportSection[] = [];
    let totalRegisteredVehicles = 0;
    let totalRunningVehicles = 0;
    let totalIdleVehicles = 0;
    let totalTrips = 0;

    for (const section of sectionMap.values()) {
      const unifiedQ = (params.get("q") || "").trim();
      const explicitFilter = Boolean(params.get("ownerQ") || params.get("vehicleQ") || unifiedQ);
      if (section.vehicles.length === 0 && (explicitFilter || !section.isActive)) {
        continue;
      }

      const regCount = section.vehicles.length;
      const operated = section.vehicles.filter((x) => x.tripCount > 0).length;
      const idle = regCount - operated;
      const sumTrips = section.vehicles.reduce((acc, x) => acc + x.tripCount, 0);

      section.summary = {
        totalRegisteredVehicles: regCount,
        vehiclesOperated: operated,
        idleVehicles: idle,
        totalTrips: sumTrips,
      };

      companies.push(section);
      totalRegisteredVehicles += regCount;
      totalRunningVehicles += operated;
      totalIdleVehicles += idle;
      totalTrips += sumTrips;
    }

    return NextResponse.json({
      date: targetDate,
      companies,
      overallSummary: {
        date: targetDate,
        totalOwnerCompanies: companies.length,
        totalRegisteredVehicles,
        totalRunningVehicles,
        totalIdleVehicles,
        totalTrips,
      },
    });
  } catch (error) {
    console.error("Daily Owner Report error:", error);
    return NextResponse.json({ error: "Failed to generate daily owner report" }, { status: 500 });
  }
}
