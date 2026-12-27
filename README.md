# KMR LOGISTICS — Corporate CRM (Uthukottai)

Enterprise fleet dispatch, Load & OUT gate token management, payment ledger, and reporting platform for **KMR LOGISTICS, Uthukottai**.

## Tech Stack
- **Framework**: Next.js 16 (App Router, TypeScript, Tailwind CSS)
- **Database**: Neon Serverless Postgres + Drizzle ORM
- **Authentication**: Better Auth (email/password, role-based access)
- **Animations**: GSAP
- **Reports & Printing**: Thermal/A4 gate token printing + `jspdf` PDF export

## Development

```bash
npm install
cp .env.example .env.local
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to access the application.

## Vercel deployment

This project requires its server-side environment variables to be configured before the first Vercel build. In **Vercel → Project → Settings → Environment Variables**, add:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon pooled PostgreSQL connection string used by the application at runtime and during Next.js build-time route initialization. |
| `BETTER_AUTH_SECRET` | Yes | Better Auth signing/encryption secret. Use a long, random secret; do not commit it. |
| `BETTER_AUTH_URL` | Recommended | Canonical application URL, e.g. the production HTTPS URL. |

For Drizzle CLI migrations, also configure `DATABASE_URL_UNPOOLED` with the Neon direct (unpooled) connection string. The Drizzle config falls back to `DATABASE_URL` when this variable is absent.

Set the variables for **Production**, **Preview**, and **Development** as appropriate. Preview deployments need a database that is safe for preview/test data; avoid pointing previews at production data unless that is intentional. Redeploy after changing environment variables.

Copy `.env.example` to `.env.local` for local development. Never commit real credentials or paste them into issues or chat.

### Serverless database connections

The application creates one PostgreSQL pool per running server instance. The pool is intentionally capped at three connections per instance; use Neon’s pooled connection string for `DATABASE_URL` and account for concurrent instances when sizing your database. Use the direct connection string only for migration tooling via `DATABASE_URL_UNPOOLED`.
