import { NextResponse, type NextRequest } from 'next/server';

/** Serves English at `/…` and Hungarian at `/hu/…`. Visitors with a Hungarian browser start in Hungarian unless they switched. */
export function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  const { pathname } = url;
  if (pathname === '/hu' || pathname.startsWith('/hu/')) return NextResponse.next();
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    url.pathname = pathname.slice(3) || '/';
    return NextResponse.redirect(url);
  }
  const prefersHu = /^hu\b/i.test(req.headers.get('accept-language')?.trim() ?? '');
  if (!req.cookies.has('lang') && prefersHu) {
    url.pathname = `/hu${pathname === '/' ? '' : pathname}`;
    const res = NextResponse.redirect(url);
    res.headers.set('Vary', 'Accept-Language, Cookie');
    return res;
  }
  url.pathname = `/en${pathname === '/' ? '' : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ['/((?!_next|studio|api|.*\\..*).*)'] };
