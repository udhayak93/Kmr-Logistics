import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const authHandlers = toNextJsHandler(auth);

export const GET = authHandlers.GET;

export async function POST(req: NextRequest) {
  // Account creation is intentionally routed through the one-time setup flow
  // or the admin-only staff API, never through the public Better Auth endpoint.
  if (req.nextUrl.pathname.endsWith("/sign-up/email")) {
    return NextResponse.json(
      { error: "Public account registration is disabled." },
      { status: 403 }
    );
  }

  return authHandlers.POST(req);
}
