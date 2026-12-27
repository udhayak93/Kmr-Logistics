import crypto from "node:crypto";
import { Pool } from "pg";
import { hashPassword } from "better-auth/crypto";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Error: DATABASE_URL is required to run database user provisioning.");
  process.exit(1);
}

const accountsToProvision = [
  {
    email: process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(),
    password: process.env.SEED_ADMIN_PASSWORD,
    name: process.env.SEED_ADMIN_NAME?.trim() || "KMR Admin",
    role: "admin",
  },
  {
    email: process.env.SEED_STAFF_EMAIL?.trim().toLowerCase(),
    password: process.env.SEED_STAFF_PASSWORD,
    name: process.env.SEED_STAFF_NAME?.trim() || "KMR Staff",
    role: "staff",
  },
];

async function runSeed() {
  const pool = new Pool({ connectionString: DATABASE_URL });
  const client = await pool.connect();

  try {
    for (const acct of accountsToProvision) {
      if (!acct.email || !acct.password) {
        console.log(
          `Skipping ${acct.role} seed: corresponding SEED_*_EMAIL or SEED_*_PASSWORD env var is not set.`
        );
        continue;
      }

      if (acct.password.length < 6) {
        throw new Error(`Password for ${acct.email} must be at least 6 characters.`);
      }

      await client.query("BEGIN");
      const existingRes = await client.query(
        `SELECT id, role FROM "user" WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [acct.email]
      );

      if (existingRes.rows.length > 0) {
        const userId = existingRes.rows[0].id;
        // Preserve existing user password — only verify credential account link & ensure active/role
        await client.query(
          `UPDATE "user" SET email_verified = TRUE, is_active = TRUE, role = $1, updated_at = NOW() WHERE id = $2`,
          [acct.role, userId]
        );
        const credRes = await client.query(
          `SELECT id FROM account WHERE user_id = $1 AND provider_id = 'credential' LIMIT 1`,
          [userId]
        );
        if (credRes.rows.length === 0) {
          const hashed = await hashPassword(acct.password);
          await client.query(
            `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
             VALUES ($1, $2, 'credential', $2, $3, NOW(), NOW())`,
            [crypto.randomUUID(), userId, hashed]
          );
          console.log(`Added missing credential record for existing ${acct.role} user: ${acct.email}`);
        } else {
          console.log(`Existing ${acct.role} account preserved (password unchanged): ${acct.email}`);
        }
      } else {
        const userId = crypto.randomUUID();
        const accountId = crypto.randomUUID();
        const hashed = await hashPassword(acct.password);

        await client.query(
          `INSERT INTO "user" (id, name, email, email_verified, role, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, TRUE, $4, TRUE, NOW(), NOW())`,
          [userId, acct.name, acct.email, acct.role]
        );
        await client.query(
          `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
           VALUES ($1, $2, 'credential', $2, $3, NOW(), NOW())`,
          [accountId, userId, hashed]
        );
        console.log(`Provisioned new ${acct.role} account: ${acct.email}`);
      }

      await client.query("COMMIT");
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runSeed();
