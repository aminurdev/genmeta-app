import { AsyncLocalStorage } from "node:async_hooks";
import type { AuthUser } from "@/types/auth";

export interface SsrRequestContext {
  verifiedUser?: AuthUser | null;
  authChecked?: boolean;
  effectiveCookieHeader?: string;
}

const ssrRequestStorage = new AsyncLocalStorage<SsrRequestContext>();

/**
 * Runs a server request handler inside an AsyncLocalStorage context so
 * middleware-verified auth state and freshly rotated cookies can be reused
 * by server functions and SSR route loaders during the same request.
 */
export function runWithSsrRequestContext<T>(
  context: SsrRequestContext,
  fn: () => T
): T {
  return ssrRequestStorage.run(context, fn);
}

export function getSsrRequestContext(): SsrRequestContext | undefined {
  return ssrRequestStorage.getStore();
}

/**
 * Merges Set-Cookie headers returned by a token refresh into an existing
 * incoming Cookie header string so downstream SSR fetches on the same request
 * authenticate with the freshly rotated tokens.
 */
export function mergeSetCookiesIntoCookieHeader(
  existingCookieHeader: string,
  setCookies: string[]
): string {
  const cookieMap = new Map<string, string>();

  if (existingCookieHeader) {
    for (const part of existingCookieHeader.split(";")) {
      const eqIdx = part.indexOf("=");
      if (eqIdx > 0) {
        const name = part.slice(0, eqIdx).trim();
        const val = part.slice(eqIdx + 1).trim();
        if (name) {
          cookieMap.set(name, val);
        }
      }
    }
  }

  for (const rawSetCookie of setCookies) {
    const firstSegment = rawSetCookie.split(";")[0] ?? "";
    const eqIdx = firstSegment.indexOf("=");
    if (eqIdx > 0) {
      const name = firstSegment.slice(0, eqIdx).trim();
      const val = firstSegment.slice(eqIdx + 1).trim();
      if (!name) continue;
      const lowerRaw = rawSetCookie.toLowerCase();
      if (val === "" || lowerRaw.includes("max-age=0")) {
        cookieMap.delete(name);
      } else {
        cookieMap.set(name, val);
      }
    }
  }

  return Array.from(cookieMap.entries())
    .map(([name, val]) => `${name}=${val}`)
    .join("; ");
}
