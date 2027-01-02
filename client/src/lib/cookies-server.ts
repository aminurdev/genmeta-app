import { createIsomorphicFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
} from "@tanstack/react-start/server";
import {
  ACCESS_COOKIE_NAME,
  LEGACY_COOKIE_NAMES,
  REFRESH_COOKIE_NAME,
  SESSION_HINT_COOKIE_NAME,
} from "./auth-constants";

export const getServerCookieHeader = createIsomorphicFn()
  .server(async (): Promise<string> => {
    try {
      const { getSsrRequestContext } = await import("@/server/request-context");
      const ssrCtx = getSsrRequestContext();
      if (ssrCtx?.effectiveCookieHeader) {
        return ssrCtx.effectiveCookieHeader;
      }
      return getRequestHeader("cookie") ?? "";
    } catch {
      return "";
    }
  })
  .client(async (): Promise<string> => "");

export const hasServerAuthCookies = createIsomorphicFn()
  .server(async (): Promise<boolean> => {
    try {
      return Boolean(
        getCookie(ACCESS_COOKIE_NAME) || getCookie(REFRESH_COOKIE_NAME)
      );
    } catch {
      return false;
    }
  })
  .client(async (): Promise<boolean> => false);

export const deleteServerTokens = createIsomorphicFn()
  .server(async (): Promise<void> => {
    try {
      deleteCookie(ACCESS_COOKIE_NAME);
      deleteCookie(REFRESH_COOKIE_NAME);
      deleteCookie(SESSION_HINT_COOKIE_NAME);
      for (const name of LEGACY_COOKIE_NAMES) {
        deleteCookie(name);
      }
    } catch {
      // Non-fatal outside request context
    }
  })
  .client(async (): Promise<void> => {});
