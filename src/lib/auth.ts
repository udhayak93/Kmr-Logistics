import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "@/db";

let authInstance: ReturnType<typeof betterAuth> | undefined;

/**
 * Create Better Auth only when a request actually needs it.
 * Avoids opening a database pool while Next.js evaluates route modules at build time.
 */
export function getAuth() {
  if (!authInstance) {
    const resolvedBaseUrl =
      process.env.BETTER_AUTH_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "http://localhost:3000");

    authInstance = betterAuth({
      database: drizzleAdapter(getDb(), {
        provider: "pg",
        schema,
      }),
      secret: process.env.BETTER_AUTH_SECRET,
      baseURL: resolvedBaseUrl,
      trustedOrigins: [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://*.vercel.app",
      ],
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
      },
      user: {
        additionalFields: {
          role: {
            type: "string",
            defaultValue: "operator",
            input: false,
          },
        },
      },
      session: {
        cookieCache: {
          enabled: true,
          maxAge: 5 * 60,
        },
      },
      plugins: [nextCookies()],
    });
  }

  return authInstance;
}

export type AuthSession = ReturnType<typeof getAuth>["$Infer"]["Session"];
