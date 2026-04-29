import { NextRequest, NextResponse } from "next/server";

// Forward the request pathname to server components via a custom request
// header. Used by app/layout.tsx to set <html lang="..."> based on the
// /[locale] segment, since the root layout lives outside the [locale]
// segment and therefore doesn't get `params.locale` directly.
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    // Apply to everything except API routes, static assets and the
    // Next.js dev tools paths.
    "/((?!_next/static|_next/image|favicon.ico|api/og).*)",
  ],
};
