/**
 * Client & Server Environment Variables (TanStack Start + Vite)
 *
 * Client-exposed variables use the Vite `VITE_` prefix via `import.meta.env`.
 * On the server (SSR, server functions, server routes, middleware), `process.env`
 * is read per-request so runtime overrides work across Node.js, Docker, and edge hosts.
 */

const DEFAULT_API_BASE_URL = "http://localhost:5000/api/v1";
const DEFAULT_APP_URL = "https://genmeta.app";

function readEnv(
  viteValue: string | undefined,
  serverKeys: string[],
  defaultValue: string = ""
): string {
  if (typeof process !== "undefined" && process.env) {
    for (const key of serverKeys) {
      const val = process.env[key];
      if (typeof val === "string" && val.trim() !== "") {
        return val.trim();
      }
    }
  }

  if (typeof viteValue === "string" && viteValue.trim() !== "") {
    return viteValue.trim();
  }

  return defaultValue;
}

/**
 * Resolve the backend Express API base URL at request time on the server
 * (or from VITE_API_BASE_URL on the client). Never throws if unset.
 */
export function getBackendApiUrl(): string {
  const url = readEnv(
    import.meta.env.VITE_API_BASE_URL,
    ["API_BASE_URL", "VITE_API_BASE_URL", "NEXT_PUBLIC_API_BASE_URL"],
    DEFAULT_API_BASE_URL
  );
  return url.replace(/\/+$/, "");
}

export function getAppUrl(): string {
  const url = readEnv(
    import.meta.env.VITE_APP_URL,
    ["VITE_APP_URL", "NEXT_PUBLIC_APP_URL"],
    DEFAULT_APP_URL
  );
  return url.replace(/\/+$/, "");
}

export const ENV = {
  get apiBaseUrl(): string {
    return getBackendApiUrl();
  },
  get backendApiUrl(): string {
    return getBackendApiUrl();
  },
  get appUrl(): string {
    return getAppUrl();
  },
  get gtmId(): string {
    return readEnv(
      import.meta.env.VITE_GTM_ID,
      ["VITE_GTM_ID", "NEXT_PUBLIC_GTM_ID"],
      ""
    );
  },
  get accessTokenExpiry(): number {
    return (
      Number(
        readEnv(
          import.meta.env.VITE_ACCESS_TOKEN_EXPIRY,
          ["VITE_ACCESS_TOKEN_EXPIRY", "NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY"],
          "15"
        )
      ) || 15
    );
  },
  get refreshTokenExpiry(): number {
    return (
      Number(
        readEnv(
          import.meta.env.VITE_REFRESH_TOKEN_EXPIRY,
          ["VITE_REFRESH_TOKEN_EXPIRY", "NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY"],
          "30"
        )
      ) || 30
    );
  },
  nodeEnv: import.meta.env.MODE || "development",
  isProduction: Boolean(import.meta.env.PROD),
  isDevelopment: Boolean(import.meta.env.DEV),
};
