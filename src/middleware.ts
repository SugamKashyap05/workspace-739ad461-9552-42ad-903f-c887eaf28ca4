import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Block direct access to recordings directory
export function middleware(request: NextRequest) {
  const url = request.nextUrl.pathname;

  if (url.startsWith('/recordings/') || url.startsWith('/public/recordings/')) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/recordings/:path*'],
};
