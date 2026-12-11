import { NextRequest, NextResponse } from "next/server";
import { resolveBrand } from "@/lib/cloud/brand";

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const headers = new Headers(request.headers);
  const brand = resolveBrand({ host: headers.get("host"), pathname, searchBrand: searchParams.get("brand") });
  headers.set("x-brand-variant", brand);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-brand-variant", brand);
  return response;
}

export const config = { matcher: ["/", "/clarify/:path*"] };
