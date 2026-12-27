import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "@/db";

const resolvedBaseUrl =
  process.env.BETTER_AUTH_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

const trustedOrigins = new Set<string>();

function addTrustedOrigin(value?: string) {
  if (!value) return;
  try {
    const candidate = value.includes("://") ? value : `https://${value}`;
    trustedOrigins.add(new URL(candidate).origin);
  } catch {
    // Ignore malformed optional deployment URLs; Better Auth still trusts baseURL.
  }
}

addTrustedOrigin(process.env.BETTER_AUTH_URL);
addTrustedOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
addTrustedOrigin(process.env.VERCEL_URL);

if (process.env.NODE_ENV !== "production") {
  addTrustedOrigin("http://localhost:3000");
  addTrustedOrigin("http://127.0.0.1:3000");
}

export const auth = betterAuth({
  database: drizzleAdapter(getDb(), {
    provider: "pg",
    schema,
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: resolvedBaseUrl,
  trustedOrigins: [...trustedOrigins],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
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
    expiresIn: 12 * 60 * 60,
    updateAge: 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
