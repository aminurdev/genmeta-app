"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useAuth } from "@/components/providers/auth-provider";
import { getClientCookie } from "@/lib/cookies-client";
import { SESSION_HINT_COOKIE_NAME } from "@/lib/auth-constants";

const APP_SYNC_CHANNEL = "genmeta-app-sync";

// Away/idle thresholds for automatic background revalidation on return
const AUTH_REVALIDATE_AWAY_MS = 30 * 1000; // 30s away -> silently sync user session
const FULL_REVALIDATE_AWAY_MS = 2 * 60 * 1000; // 2m away -> revalidate all active queries + SSR loaders
const MIN_REVALIDATE_COOLDOWN_MS = 15 * 1000; // Prevent burst refetches when focus + visibility fire together

/**
 * Automatically refreshes stale queries, SSR route loaders, and auth state
 * when the user returns to the site after switching tabs/apps, waking from sleep,
 * reconnecting online, or restoring from browser bfcache.
 *
 * Works alongside TanStack Query's native `refetchOnWindowFocus: true` and
 * `refetchOnReconnect: true` without flashing full-page loading spinners.
 */
export function AutoRevalidateListener() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { isAuthenticated, refreshUser, setUser } = useAuth();

  const hiddenAtRef = useRef<number | null>(null);
  const lastBlurredAtRef = useRef<number | null>(null);
  const lastRevalidateAtRef = useRef<number>(0);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    lastRevalidateAtRef.current = Date.now();

    const revalidateOnReturn = (
      reason: "visibility" | "focus" | "online" | "pageshow",
      forceFull = false
    ) => {
      if (document.visibilityState === "hidden") {
        return;
      }

      const now = Date.now();
      if (!forceFull && now - lastRevalidateAtRef.current < MIN_REVALIDATE_COOLDOWN_MS) {
        return;
      }

      const awaySince =
        reason === "visibility"
          ? hiddenAtRef.current
          : lastBlurredAtRef.current ?? hiddenAtRef.current;
      const awayDuration = awaySince ? now - awaySince : 0;

      hiddenAtRef.current = null;
      lastBlurredAtRef.current = null;

      const shouldRefreshAuth =
        forceFull || awayDuration >= AUTH_REVALIDATE_AWAY_MS;
      const shouldFullRevalidate =
        forceFull || awayDuration >= FULL_REVALIDATE_AWAY_MS;

      if (!shouldRefreshAuth && !shouldFullRevalidate) {
        return;
      }

      lastRevalidateAtRef.current = now;

      // 1. Silently sync auth session (credits, plan, role, or logout in another tab/device)
      const hasSessionHint = getClientCookie(SESSION_HINT_COOKIE_NAME) === "1";
      if (shouldRefreshAuth && (isAuthenticatedRef.current || hasSessionHint)) {
        void refreshUser({ silent: true });
      }

      // 2. After extended absence, reconnect, or bfcache restore, invalidate active queries & SSR loaders
      if (shouldFullRevalidate) {
        void queryClient.invalidateQueries({ refetchType: "active" });
        void router.invalidate({ sync: false });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === "visible") {
        revalidateOnReturn("visibility");
      }
    };

    const handleWindowBlur = () => {
      lastBlurredAtRef.current = Date.now();
    };

    const handleWindowFocus = () => {
      revalidateOnReturn("focus");
    };

    const handleOnline = () => {
      revalidateOnReturn("online", true);
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        // Restored from browser Back/Forward Cache (bfcache)
        revalidateOnReturn("pageshow", true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pageshow", handlePageShow);

    // Cross-tab auth/data sync via BroadcastChannel
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(APP_SYNC_CHANNEL);
        channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
          const messageType = event.data?.type;
          if (messageType === "auth-logout") {
            setUser(null);
            queryClient.clear();
            void router.invalidate({ sync: false });
          } else if (messageType === "auth-refresh") {
            void refreshUser({ silent: true });
            void queryClient.invalidateQueries({ refetchType: "active" });
            void router.invalidate({ sync: false });
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pageshow", handlePageShow);
      if (channel) {
        channel.close();
      }
    };
  }, [queryClient, refreshUser, router, setUser]);

  return null;
}
