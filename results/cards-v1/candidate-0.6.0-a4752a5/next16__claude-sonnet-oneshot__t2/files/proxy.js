import { NextResponse } from "next/server";

export function proxy(request) {
  const url = request.nextUrl.clone();
  url.pathname = "/new/" + url.pathname.slice("/old/".length);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: "/old/:path*",
};
