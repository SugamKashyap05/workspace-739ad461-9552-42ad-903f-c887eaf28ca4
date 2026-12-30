import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'X-XSS-Protection': '0',
};

function addSecurityHeaders(response: NextResponse) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }
  return response;
}

// Block direct access to recordings directory
export function middleware(request: NextRequest) {
  const url = request.nextUrl.pathname;

  if (url.startsWith('/recordings/') || url.startsWith('/public/recordings/')) {
    return addSecurityHeaders(
      NextResponse.redirect(new URL('/', request.url))
    );
  }

  return addSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ['/recordings/:path*', '/api/:path*'],
};
