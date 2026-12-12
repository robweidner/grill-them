import { NextRequest, NextResponse } from "next/server";
import { isClarifyHost, resolveBrand } from "@/lib/cloud/brand";
import { clarifyRedirectOrigin, isGrillHost } from "@/lib/cloud/domains";

export function proxy(request: NextRequest) {
  const { pathname, searchParams, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  const host = headers.get("host");
  const clarifyHost = isClarifyHost(host);

  if (pathname === "/clarify") {
    // On a pleaseclarify.* host the page has one address: the home page.
    if (clarifyHost) {
      const home = request.nextUrl.clone();
      home.pathname = "/";
      return NextResponse.redirect(home, 308);
    }
    // On grillthem.app the old address moves only when the switch is on.
    const origin = isGrillHost(host) ? clarifyRedirectOrigin() : null;
    if (origin) return NextResponse.redirect(new URL(`/${search}`, origin), 308);
  }

  // The Grill Them social images never show on a Please Clarify host. Serve the Please Clarify card there instead.
  if (pathname === "/opengraph-image" || pathname === "/twitter-image") {
    return clarifyHost ? NextResponse.rewrite(new URL("/clarify/social-card", request.url)) : NextResponse.next();
  }

  const brand = resolveBrand({ host, pathname, searchBrand: searchParams.get("brand") });
  headers.set("x-brand-variant", brand);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-brand-variant", brand);
  return response;
}

export const config = { matcher: ["/", "/clarify/:path*", "/opengraph-image", "/twitter-image"] };
