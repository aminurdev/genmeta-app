import { createServerFn } from "@tanstack/react-start";
import {
  getCookie,
  getRequestHeader,
  setResponseHeader,
} from "@tanstack/react-start/server";
import { getBackendApiUrl } from "@/lib/env";
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "@/lib/auth-constants";
import type { AuthUser } from "@/types/auth";
import { getSsrRequestContext } from "@/server/request-context";

/**
 * Fetches the authenticated user on the server using incoming HttpOnly cookies.
 * Reuses middleware-verified SSR request context when available to avoid
 * duplicate /users/me or refresh-token calls during the same SSR request.
 * Silently rotates an expired access token when a valid refresh token cookie exists.
 */
export const getSessionUserFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthUser | null> => {
    const ssrCtx = getSsrRequestContext();
    if (ssrCtx?.authChecked) {
      if (ssrCtx.verifiedUser) {
        setResponseHeader("Cache-Control", "private, no-store");
      }
      return ssrCtx.verifiedUser ?? null;
    }

    const accessCookie = getCookie(ACCESS_COOKIE_NAME);
    const refreshCookie = getCookie(REFRESH_COOKIE_NAME);

    if (!accessCookie && !refreshCookie) {
      return null;
    }

    const cookieHeader =
      ssrCtx?.effectiveCookieHeader ?? getRequestHeader("cookie") ?? "";
    const backendApiUrl = getBackendApiUrl();

    if (accessCookie) {
      try {
        const res = await fetch(`${backendApiUrl}/users/me`, {
          method: "GET",
          headers: { cookie: cookieHeader },
          cache: "no-store",
        });

        if (res.ok) {
          const json = await res.json();
          const user = json?.data?.user ?? null;
          if (user) {
            setResponseHeader("Cache-Control", "private, no-store");
            return user as AuthUser;
          }
        }
      } catch {
        // Fall through to refresh attempt
      }
    }

    if (refreshCookie) {
      try {
        const origin =
          getRequestHeader("origin") ||
          `http://${getRequestHeader("host") || "localhost:3000"}`;
        const refreshRes = await fetch(`${backendApiUrl}/users/refresh-token`, {
          method: "POST",
          headers: {
            cookie: cookieHeader,
            origin,
            "content-type": "application/json",
          },
          body: "{}",
          cache: "no-store",
        });

        if (refreshRes.ok) {
          const json = await refreshRes.json();
          if (typeof refreshRes.headers.getSetCookie === "function") {
            const setCookies = refreshRes.headers.getSetCookie();
            if (setCookies.length > 0) {
              setResponseHeader("Set-Cookie", setCookies);
            }
          }
          setResponseHeader("Cache-Control", "private, no-store");
          return (json?.data?.user ?? null) as AuthUser | null;
        }
      } catch {
        // Ignore transient network errors
      }
    }

    return null;
  }
);
