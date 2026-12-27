import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { appSettings, registrationStates } from "./schema";

let initialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Ensures PostgreSQL monotonic sequences, default settings row,
 * and initial registration states (Tamil Nadu and Andhra Pradesh) exist.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (initialized) return;
  if (!initPromise) {
    initPromise = (async () => {
      const db = getDb();
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS trip_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS load_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);
      await db.execute(sql`CREATE SEQUENCE IF NOT EXISTS out_token_serial_seq START WITH 1 INCREMENT BY 1 NO CYCLE`);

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

      initialized = true;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
