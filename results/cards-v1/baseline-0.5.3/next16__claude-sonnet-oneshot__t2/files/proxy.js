import { NextResponse } from "next/server";

export function proxy(request) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/old/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/new/" + pathname.slice("/old/".length);
    return NextResponse.redirect(url);
  }
}

export const config = {
  matcher: "/old/:path*",
};
