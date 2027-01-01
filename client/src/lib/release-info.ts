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

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour (replaces Next.js revalidate: 3600)
let cachedRelease: { data: ReleaseInfo | null; expiresAt: number } | null = null;

async function fetchLatestReleaseFromGitHub(): Promise<ReleaseInfo | null> {
  const now = Date.now();
  if (cachedRelease && cachedRelease.expiresAt > now) {
    return cachedRelease.data;
  }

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

    cachedRelease = { data: release, expiresAt: now + CACHE_TTL_MS };
    return release;
  } catch (error) {
    console.error("Error fetching release info:", error);
    return cachedRelease?.data ?? null;
  }
}

export const getLatestRelease = createServerFn({ method: "GET" }).handler(
  async (): Promise<ReleaseInfo | null> => {
    return fetchLatestReleaseFromGitHub();
  }
);
