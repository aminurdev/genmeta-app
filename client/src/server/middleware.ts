import { createMiddleware } from "@tanstack/react-start";
import { getBackendApiUrl } from "@/lib/env";
import {
  ACCESS_COOKIE_NAME,
  LEGACY_COOKIE_NAMES,
  REFRESH_COOKIE_NAME,
  SESSION_HINT_COOKIE_NAME,
} from "@/lib/auth-constants";
import type { AuthUser } from "@/types/auth";
import {
  mergeSetCookiesIntoCookieHeader,
  runWithSsrRequestContext,
} from "@/server/request-context";

type VerifiedUser = AuthUser;

const PERMANENT_REDIRECTS: Record<string, string> = {
  "/ai-metadata-generator-for-adobe-stock": "/for-adobe-stock",
  "/genmeta-for-adobe-stock": "/for-adobe-stock",
  "/ai-metadata-generator-for-shutterstock": "/for-shutterstock",
  "/genmeta-for-shutterstock": "/for-shutterstock",
  "/genmeta-for-freepik": "/for-freepik",
  "/ai-metadata-generator-for-vectors": "/for-vectors",
  "/ai-metadata-generator-for-stock-video": "/for-stock-video",
};

const AUTH_ROUTES = new Set(["/login", "/signup", "/reset-password"]);
const PROTECTED_ROUTES = [
  /^\/dashboard(\/.*)?$/,
  /^\/payment-status(\/.*)?$/,
  /^\/settings(\/.*)?$/,
];
const ADMIN_ROUTES = [/^\/admin(\/.*)?$/];

const SKIP_MIDDLEWARE_REGEX =
  /^\/(api|_serverFn|@vite|@fs|node_modules|assets|Assets|auth|user|favicon\.ico)|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|woff2?|map|txt|xml)$/i;

function parseCookies(cookieHeader: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx > 0) {
      const name = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      if (name) {
        map.set(name, val);
      }
    }
  }
  return map;
}

function buildExpiredCookieHeader(name: string): string {
  return `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0`;
}

function appendClearedAuthCookies(headers: Headers): void {
  headers.append("Set-Cookie", buildExpiredCookieHeader(ACCESS_COOKIE_NAME));
  headers.append("Set-Cookie", buildExpiredCookieHeader(REFRESH_COOKIE_NAME));
  headers.append(
    "Set-Cookie",
    buildExpiredCookieHeader(SESSION_HINT_COOKIE_NAME)
  );
  for (const name of LEGACY_COOKIE_NAMES) {
    headers.append("Set-Cookie", buildExpiredCookieHeader(name));
  }
}

function appendSetCookies(headers: Headers, setCookies: string[]): void {
  for (const sc of setCookies) {
    headers.append("Set-Cookie", sc);
  }
}

function buildRedirectResponse(
  location: string,
  status: 302 | 307 | 308 = 307,
  options?: {
    setCookies?: string[];
    clearCookies?: boolean;
  }
): Response {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "private, no-store",
  });
  if (options?.clearCookies) {
    appendClearedAuthCookies(headers);
  }
  if (options?.setCookies?.length) {
    appendSetCookies(headers, options.setCookies);
  }
  return new Response(null, { status, headers });
}

/**
 * Permanent 308 SEO redirects migrated from next.config.ts redirects().
 */
export const seoRedirectMiddleware = createMiddleware().server(
  async ({ next, request }) => {
    const url = new URL(request.url);
    const normalizedPath =
      url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    const destination = PERMANENT_REDIRECTS[normalizedPath];

    if (destination) {
      const target = new URL(destination, url.origin);
      target.search = url.search;
      return new Response(null, {
        status: 308,
        headers: {
          Location: `${target.pathname}${target.search}`,
        },
      });
    }

    return next();
  }
);

/**
 * Auth verification, silent refresh-token rotation, RBAC enforcement,
 * and private Cache-Control headers migrated from src/proxy.ts.
 */
export const authProxyMiddleware = createMiddleware().server(
  async ({ next, request, handlerType }) => {
    // Only guard document/router requests (skip server functions & API/static paths)
    if (handlerType === "serverFn") {
      return next();
    }

    const url = new URL(request.url);
    const { pathname, search } = url;

    if (SKIP_MIDDLEWARE_REGEX.test(pathname)) {
      return next();
    }

    const cookieHeader = request.headers.get("cookie") || "";
    const cookies = parseCookies(cookieHeader);
    const accessCookie = cookies.get(ACCESS_COOKIE_NAME);
    const refreshCookie = cookies.get(REFRESH_COOKIE_NAME);
    const hasAnyAuthCookie = Boolean(accessCookie || refreshCookie);

    const isAuthRoute = AUTH_ROUTES.has(pathname);
    const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
      route.test(pathname)
    );
    const isAdminRoute = ADMIN_ROUTES.some((route) => route.test(pathname));

    // 0ms fast-path when there are no session cookies at all
    if (!hasAnyAuthCookie) {
      if (isProtectedRoute || isAdminRoute) {
        const loginUrl = new URL("/login", url.origin);
        loginUrl.searchParams.set("redirectPath", `${pathname}${search}`);
        return buildRedirectResponse(
          `${loginUrl.pathname}${loginUrl.search}`,
          307
        );
      }
      return runWithSsrRequestContext(
        {
          verifiedUser: null,
          authChecked: true,
          effectiveCookieHeader: cookieHeader,
        },
        () => next()
      );
    }

    const backendApiUrl = getBackendApiUrl();

    let verifiedUser: VerifiedUser | null = null;
    let rotatedSetCookies: string[] = [];
    let backendRejected = false;

    // 1. Validate existing access token if present
    if (accessCookie) {
      try {
        const meRes = await fetch(`${backendApiUrl}/users/me`, {
          method: "GET",
          headers: { cookie: cookieHeader },
          cache: "no-store",
        });

        if (meRes.ok) {
          const json = await meRes.json();
          verifiedUser = json?.data?.user || null;
        } else if (meRes.status === 401 || meRes.status === 403) {
          backendRejected = true;
        }
      } catch {
        // Transient backend error; allow fallback to refresh or safe handling
      }
    }

    // 2. Silently rotate expired/missing access token if refresh token cookie exists
    if (!verifiedUser && refreshCookie) {
      try {
        const refreshRes = await fetch(`${backendApiUrl}/users/refresh-token`, {
          method: "POST",
          headers: {
            cookie: cookieHeader,
            origin: url.origin,
            "content-type": "application/json",
          },
          body: "{}",
          cache: "no-store",
        });

        if (refreshRes.ok) {
          const json = await refreshRes.json();
          verifiedUser = json?.data?.user || null;
          if (typeof refreshRes.headers.getSetCookie === "function") {
            rotatedSetCookies = refreshRes.headers.getSetCookie();
          }
          backendRejected = false;
        } else if (refreshRes.status === 401 || refreshRes.status === 403) {
          backendRejected = true;
        }
      } catch {
        // Ignore transient network errors
      }
    }

    // 3. Dead/revoked session cleanup to prevent redirect loops
    if (!verifiedUser) {
      if (isProtectedRoute || isAdminRoute) {
        const loginUrl = new URL("/login", url.origin);
        loginUrl.searchParams.set("redirectPath", `${pathname}${search}`);
        return buildRedirectResponse(
          `${loginUrl.pathname}${loginUrl.search}`,
          307,
          { clearCookies: backendRejected }
        );
      }

      const result = await runWithSsrRequestContext(
        {
          verifiedUser: null,
          authChecked: true,
          effectiveCookieHeader: "",
        },
        () => next()
      );
      if (backendRejected) {
        appendClearedAuthCookies(result.response.headers);
      }
      return result;
    }

    // 4. Authenticated user trying to visit /login, /signup, or /reset-password
    if (isAuthRoute) {
      return buildRedirectResponse("/dashboard", 307, {
        setCookies: rotatedSetCookies,
      });
    }

    // 5. Verified RBAC check for admin routes
    if (isAdminRoute) {
      const userRole = verifiedUser.role;
      const isAdmin = userRole === "admin" || userRole === "superAdmin";

      if (!isAdmin) {
        return buildRedirectResponse("/dashboard", 307, {
          setCookies: rotatedSetCookies,
        });
      }

      const isSuperAdminOnlyRoute =
        pathname.startsWith("/admin/super-admin") ||
        pathname.startsWith("/admin/scheduler") ||
        pathname.startsWith("/admin/backup") ||
        pathname.startsWith("/admin/ai-api");

      if (isSuperAdminOnlyRoute && userRole !== "superAdmin") {
        return buildRedirectResponse("/admin", 307, {
          setCookies: rotatedSetCookies,
        });
      }
    }

    const effectiveCookieHeader =
      rotatedSetCookies.length > 0
        ? mergeSetCookiesIntoCookieHeader(cookieHeader, rotatedSetCookies)
        : cookieHeader;

    const result = await runWithSsrRequestContext(
      {
        verifiedUser,
        authChecked: true,
        effectiveCookieHeader,
      },
      () => next()
    );
    if (rotatedSetCookies.length > 0) {
      appendSetCookies(result.response.headers, rotatedSetCookies);
    }
    if (isProtectedRoute || isAdminRoute) {
      result.response.headers.set("Cache-Control", "private, no-store");
    }
    return result;
  }
);
