import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
    const path = request.nextUrl.pathname;

    // Public paths that don't require auth
    if (path === "/login" || path.startsWith("/api/auth")) {
        return NextResponse.next();
    }

    // Check for session cookie
    const session = request.cookies.get("admin_session");

    if (!session) {
        // Redirect to login if no session
        return NextResponse.redirect(new URL("/login", request.url));
    }

    return NextResponse.next();
}

export const config = {
    // Protect all routes except static files, favicon, etc.
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
