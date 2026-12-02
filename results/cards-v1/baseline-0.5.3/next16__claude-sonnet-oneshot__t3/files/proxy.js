import { NextResponse } from 'next/server'

export function proxy(request) {
  const { pathname, search } = request.nextUrl

  if (pathname.startsWith('/old/')) {
    const newPathname = '/new/' + pathname.slice('/old/'.length)
    return NextResponse.redirect(new URL(newPathname + search, request.url))
  }
}

export const config = {
  matcher: '/old/:path*',
}
