import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { requireAdmin } from "./lib/security";
import { readSession } from "./lib/organizerAuth";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/organizer/dashboard")) {
    if (readSession(request.cookies.get("lp_organizer")?.value)) return;
    const login = new URL("/organizer/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }
  if (["/admin/login", "/admin/reset-password"].includes(request.nextUrl.pathname)) return;
  const denied = await requireAdmin(request);
  if (!denied) return;
  const login = new URL("/admin/login", request.url);
  login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(login);
}
export const config = { matcher: ["/admin/:path*", "/organizer/dashboard/:path*"] };

