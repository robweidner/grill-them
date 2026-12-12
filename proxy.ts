import { NextRequest, NextResponse } from "next/server";
import { resolveBrand } from "@/lib/cloud/brand";
import { clarifyRedirect } from "@/lib/cloud/domains";

export function proxy(request: NextRequest) {
  const { pathname, searchParams, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  const host = headers.get("host");

  if (pathname === "/clarify") {
    // On pleaseclarify.com the page has one address: the home page. grillthem.app follows the switch.
    const destination = clarifyRedirect(host, search);
    if (destination) return NextResponse.redirect(destination, 308);
  }

  const brand = resolveBrand({ host, pathname, searchBrand: searchParams.get("brand") });
  headers.set("x-brand-variant", brand);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-brand-variant", brand);
  return response;
}

export const config = { matcher: ["/", "/clarify/:path*"] };
