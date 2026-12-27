import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { appSettings } from "./schema";

let initialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Ensures PostgreSQL monotonic sequences and default settings row exist.
 * Safe to call repeatedly across cold starts.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      const db = getDb();
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS trip_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS load_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS out_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      // Additive fleet-trip fields; safe for existing production databases.
      await db.execute(sql`ALTER TABLE trips ADD COLUMN IF NOT EXISTS start_km integer`);
      await db.execute(sql`ALTER TABLE trips ADD COLUMN IF NOT EXISTS end_km integer`);
      await db.execute(sql`ALTER TABLE trips ADD COLUMN IF NOT EXISTS from_location text`);
      await db.execute(sql`ALTER TABLE trips ADD COLUMN IF NOT EXISTS to_location text`);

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

      initialized = true;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
