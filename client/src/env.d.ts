/// <reference types="vite/client" />

declare global {
  interface ImportMetaEnv {
    readonly VITE_API_BASE_URL?: string;
    readonly VITE_APP_URL?: string;
    readonly VITE_GTM_ID?: string;
    readonly VITE_ACCESS_TOKEN_EXPIRY?: string;
    readonly VITE_REFRESH_TOKEN_EXPIRY?: string;
  }

  namespace NodeJS {
    interface ProcessEnv {
      readonly API_BASE_URL?: string;
      readonly VITE_API_BASE_URL?: string;
      readonly VITE_APP_URL?: string;
      readonly VITE_GTM_ID?: string;
      readonly VITE_ACCESS_TOKEN_EXPIRY?: string;
      readonly VITE_REFRESH_TOKEN_EXPIRY?: string;
      readonly NEXT_PUBLIC_API_BASE_URL?: string;
      readonly NEXT_PUBLIC_APP_URL?: string;
      readonly NEXT_PUBLIC_GTM_ID?: string;
      readonly NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY?: string;
      readonly NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY?: string;
      readonly NODE_ENV?: "development" | "production" | "test";
      readonly PORT?: string;
    }
  }
}

export {};
