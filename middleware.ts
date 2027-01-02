import { NextRequest, NextResponse } from "next/server";
import { match as matchLocale } from "@formatjs/intl-localematcher";
import Negotiator from "negotiator";
import { i18n } from "./lib/i18n/config";
import { SECURITY_APPROVAL_DEMO, SECURITY_APPROVAL_DEMO_API_ORIGIN } from "./lib/security-approval-demo";
import {
  isSecurityApprovalFormPath,
  isSecurityApprovalPaymentPath,
  KASHIER_CHECKOUT_ORIGIN,
  SECURITY_APPROVAL_API_BASE,
} from "./lib/security-approval-routes";

function getLocale(request: NextRequest): string {
  const negotiatorHeaders: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    negotiatorHeaders[key] = value;
  });

  const languages = new Negotiator({ headers: negotiatorHeaders }).languages();
  try {
    return matchLocale(languages, [...i18n.locales], i18n.defaultLocale);
  } catch {
    return i18n.defaultLocale;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isSecurityApprovalPaymentPath(pathname)) {
    const isForm = isSecurityApprovalFormPath(pathname);
    const isDev = process.env.NODE_ENV === "development";
    const isDemo = SECURITY_APPROVAL_DEMO && ["localhost", "127.0.0.1"].includes(request.nextUrl.hostname);
    const nonce = crypto.randomUUID();
    const apiUrl = URL.canParse(SECURITY_APPROVAL_API_BASE, request.nextUrl.origin)
      ? new URL(SECURITY_APPROVAL_API_BASE, request.nextUrl.origin)
      : null;
    const connect = ["'self'"];
    if (apiUrl?.protocol === "https:" || (isDemo && apiUrl?.origin === SECURITY_APPROVAL_DEMO_API_ORIGIN)) {
      connect.push(apiUrl.origin);
    }
    if (isDev) connect.push(`${request.nextUrl.protocol === "https:" ? "wss" : "ws"}://${request.nextUrl.host}`);

    const frameSources = isForm
      ? [KASHIER_CHECKOUT_ORIGIN, ...(isDemo ? [SECURITY_APPROVAL_DEMO_API_ORIGIN] : [])].join(" ")
      : "'none'";
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ""}`,
      "script-src-attr 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://bopwebsitestorage.blob.core.windows.net/assets/images/news/logo.png https://images.seeklogo.com/logo-png/54/2/banque-misr-logo-png_seeklogo-545884.png",
      "font-src 'self'",
      `connect-src ${connect.join(" ")}`,
      `frame-src ${frameSources}`,
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ].join("; ");

    // Next.js reads the request CSP during server rendering to nonce its bootstrap scripts.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("Content-Security-Policy", csp);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Permissions-Policy", isForm ? `payment=(self "${KASHIER_CHECKOUT_ORIGIN}")` : "payment=()");
    return response;
  }

  // Skip internal paths, API routes, static files, and admin panel
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/admin") ||
    pathname.includes(".") // static files like /logo.png, /favicon.ico
  ) {
    return;
  }

  // Check if the pathname already starts with a supported locale
  const pathnameHasLocale = i18n.locales.some(
    (locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
  );

  if (pathnameHasLocale) return;

  // Redirect to the detected or default locale
  const locale = getLocale(request);
  const newUrl = new URL(`/${locale}${pathname === "/" ? "" : pathname}`, request.url);
  return NextResponse.redirect(newUrl);
}

export const config = {
  // Match all paths except internal Next.js paths and static files
  matcher: ["/((?!_next|api|admin|.*\\..*).*)"],
};
