import { createFileRoute } from "@tanstack/react-router";

function jsonNoStore(body: { country: string; source: string }) {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function normalizeIp(raw: string): string {
  let ip = raw.trim();
  if (ip.startsWith("[")) {
    const end = ip.indexOf("]");
    if (end !== -1) ip = ip.slice(1, end);
  } else if (ip.includes(".") && ip.includes(":")) {
    ip = ip.toLowerCase().startsWith("::ffff:")
      ? ip.slice(7)
      : ip.split(":")[0];
  }
  return ip;
}

function isPrivateOrLocalIp(ip: string): boolean {
  if (!ip) return true;
  const lower = ip.toLowerCase();
  if (
    lower === "::1" ||
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower.startsWith("127.") ||
    lower.startsWith("10.") ||
    lower.startsWith("192.168.") ||
    lower.startsWith("169.254.") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:")
  ) {
    return true;
  }

  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }

  const match100 = /^100\.(\d+)\./.exec(lower);
  if (match100) {
    const second = Number(match100[1]);
    if (second >= 64 && second <= 127) return true;
  }

  return false;
}

function getClientIp(request: Request): string | null {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
    request.headers.get("x-client-ip"),
    ...(request.headers.get("x-forwarded-for")?.split(",") ?? []),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const ip = normalizeIp(candidate);
    if (ip && !isPrivateOrLocalIp(ip)) {
      return ip;
    }
  }

  return null;
}

export const Route = createFileRoute("/api/country")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          // 1. Check edge/CDN geolocation headers (Cloudflare, Vercel, etc.)
          const headerCountry =
            request.headers.get("cf-ipcountry") ||
            request.headers.get("x-vercel-ip-country") ||
            request.headers.get("x-country-code") ||
            request.headers.get("x-country");

          if (
            headerCountry &&
            /^[a-z]{2}$/i.test(headerCountry) &&
            headerCountry.toUpperCase() !== "XX"
          ) {
            return jsonNoStore({
              country: headerCountry.toUpperCase(),
              source: "header",
            });
          }

          // 2. Look up the visitor's real public IP via ip-api.com
          const clientIp = getClientIp(request);
          const isDev = process.env.NODE_ENV === "development";
          const lookupUrl = clientIp
            ? `http://ip-api.com/json/${encodeURIComponent(clientIp)}?fields=status,countryCode`
            : isDev
              ? "http://ip-api.com/json?fields=status,countryCode"
              : null;

          if (lookupUrl) {
            const res = await fetch(lookupUrl, {
              cache: "no-store",
              signal: AbortSignal.timeout(3000),
            });

            if (res.ok) {
              const data = await res.json();
              if (data?.status === "success" && data?.countryCode) {
                return jsonNoStore({
                  country: String(data.countryCode).toUpperCase(),
                  source: "ip-api",
                });
              }
            }
          }
        } catch (error) {
          console.error("Country detection error:", error);
        }

        return jsonNoStore({ country: "UNKNOWN", source: "default" });
      },
    },
  },
});
