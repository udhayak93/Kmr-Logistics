import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { appSettings, registrationStates } from "./schema";

let initialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Ensures PostgreSQL monotonic sequences, default settings row,
 * initial registration states (Tamil Nadu and Andhra Pradesh), and
 * non-destructive backfills for existing Owner, Driver, Vehicle, and Trip data.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      const db = getDb();
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS trip_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS load_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS out_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS owner_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS driver_code_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);

      await db
        .insert(appSettings)
        .values({
          id: 1,
          companyName: "KMR LOGISTICS",
          location: "UTHUKOTTAI",
          defaultStatePrefix: "TN",
          defaultCashAmount: "0.00",
          defaultCreditAmount: "0.00",
          tokenFooterText: "Authorized Gate Pass • KMR LOGISTICS, Uthukottai",
        })
        .onConflictDoNothing({ target: appSettings.id });

      // Seed ONLY Tamil Nadu (default) and Andhra Pradesh when no states exist yet
      const stateCountRes = await db.execute(
        sql`SELECT COUNT(*)::int AS cnt FROM registration_states`
      );
      if (Number(stateCountRes.rows[0]?.cnt ?? 0) === 0) {
        await db
          .insert(registrationStates)
          .values([
            { code: "TN", name: "Tamil Nadu", isActive: true, sortOrder: 1 },
            { code: "AP", name: "Andhra Pradesh", isActive: true, sortOrder: 2 },
          ])
          .onConflictDoNothing({ target: registrationStates.code });
      }

      // Safely backfill owner_code & owner_name for any existing Owner/Customer records
      await db.execute(sql`
        UPDATE customers
        SET
          owner_code = COALESCE(owner_code, 'OWN-' || LPAD(nextval('owner_code_seq')::text, 4, '0')),
          owner_name = COALESCE(NULLIF(BTRIM(owner_name), ''), name)
        WHERE owner_code IS NULL OR owner_name IS NULL OR BTRIM(owner_name) = ''
      `);

      // Safely backfill drivers from existing vehicles that do not yet have a linked driver record
      const unlinkedVehicles = await db.execute(sql`
        SELECT id, driver_name, contact_details
        FROM vehicles
        WHERE current_driver_id IS NULL
          AND driver_name IS NOT NULL
          AND BTRIM(driver_name) <> ''
      `);

      for (const vRow of unlinkedVehicles.rows) {
        const vehicleId = String(vRow.id);
        const dName = String(vRow.driver_name).trim();
        const dMobile = String(vRow.contact_details || "").trim() || "—";

        // Check if an existing driver already points to this vehicle
        const existingDriver = await db.execute(sql`
          SELECT id FROM drivers WHERE assigned_vehicle_id = ${vehicleId} LIMIT 1
        `);

        let driverId: string;
        if (existingDriver.rows.length > 0) {
          driverId = String(existingDriver.rows[0].id);
        } else {
          const inserted = await db.execute(sql`
            INSERT INTO drivers (driver_code, name, mobile, assigned_vehicle_id, is_active)
            VALUES (
              'DRV-' || LPAD(nextval('driver_code_seq')::text, 4, '0'),
              ${dName},
              ${dMobile},
              ${vehicleId},
              TRUE
            )
            RETURNING id
          `);
          driverId = String(inserted.rows[0].id);
        }

        await db.execute(sql`
          UPDATE vehicles
          SET current_driver_id = ${driverId}
          WHERE id = ${vehicleId} AND current_driver_id IS NULL
        `);
      }

      // Safely backfill trip_date (IST YYYY-MM-DD) and historical snapshots on existing trips
      await db.execute(sql`
        UPDATE trips t
        SET
          trip_date = COALESCE(t.trip_date, TO_CHAR(t.entry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')),
          driver_id = COALESCE(t.driver_id, v.current_driver_id),
          vehicle_type = COALESCE(t.vehicle_type, v.vehicle_type, 'Lorry'),
          owner_code_snapshot = COALESCE(t.owner_code_snapshot, c.owner_code),
          owner_name = COALESCE(t.owner_name, c.owner_name, c.name),
          owner_mobile = COALESCE(t.owner_mobile, c.contact_phone)
        FROM vehicles v
        LEFT JOIN customers c ON c.id = v.customer_id
        WHERE t.vehicle_id = v.id
          AND (
            t.trip_date IS NULL
            OR t.driver_id IS NULL
            OR t.vehicle_type IS NULL
            OR t.owner_code_snapshot IS NULL
            OR t.owner_name IS NULL
          )
      `);

      initialized = true;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
