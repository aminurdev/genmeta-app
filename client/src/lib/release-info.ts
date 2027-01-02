import { createServerFn } from "@tanstack/react-start";

export interface GitHubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export type ReleaseInfo = {
  downloadUrl: string;
  fileSize: number;
  publishedAt: string;
  version: string;
};

const FRESH_TTL_MS = 15 * 60 * 1000; // Serve fresh from memory for 15 minutes
const STALE_TTL_MS = 60 * 60 * 1000; // Serve stale while revalidating in background up to 1 hour

let cachedRelease: {
  data: ReleaseInfo | null;
  staleAt: number;
  expiresAt: number;
} | null = null;
let inflightRefresh: Promise<ReleaseInfo | null> | null = null;

async function refreshReleaseFromGitHub(): Promise<ReleaseInfo | null> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  inflightRefresh = (async () => {
    try {
      const response = await fetch(
        "https://api.github.com/repos/aminurdev/genmeta-app/releases/latest",
        {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "genmeta-web-client",
          },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!response.ok) throw new Error("Failed to fetch release info");
      const data = await response.json();

      // Find the Windows executable in the assets
      const windowsExe = data.assets?.find(
        (asset: GitHubAsset) =>
          asset.name.startsWith("GenMeta-Setup-") && asset.name.endsWith(".exe")
      );

      const release: ReleaseInfo = {
        version: data.tag_name,
        downloadUrl: windowsExe?.browser_download_url ?? "",
        fileSize: windowsExe?.size
          ? Math.round(windowsExe.size / (1024 * 1024))
          : 0,
        publishedAt: data.published_at,
      };

      const now = Date.now();
      cachedRelease = {
        data: release,
        staleAt: now + FRESH_TTL_MS,
        expiresAt: now + STALE_TTL_MS,
      };
      return release;
    } catch (error) {
      console.error("Error fetching release info:", error);
      return cachedRelease?.data ?? null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

async function fetchLatestReleaseFromGitHub(): Promise<ReleaseInfo | null> {
  const now = Date.now();

  if (cachedRelease) {
    if (now < cachedRelease.staleAt) {
      return cachedRelease.data;
    }
    if (now < cachedRelease.expiresAt) {
      // Stale-While-Revalidate: return cached release immediately and refresh in background
      void refreshReleaseFromGitHub();
      return cachedRelease.data;
    }
  }

  return refreshReleaseFromGitHub();
}

export const getLatestRelease = createServerFn({ method: "GET" }).handler(
  async (): Promise<ReleaseInfo | null> => {
    return fetchLatestReleaseFromGitHub();
  }
);
