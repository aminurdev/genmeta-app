import { createFileRoute } from "@tanstack/react-router";
import { getBackendApiUrl } from "@/lib/env";

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

async function proxyToBackend(request: Request, splat: string) {
  const url = new URL(request.url);
  const backendBase = getBackendApiUrl();
  const targetPath = splat.replace(/^\/+/, "");
  const upstreamUrl = `${backendBase}/${targetPath}${url.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  if (!headers.has("x-forwarded-host") && url.host) {
    headers.set("x-forwarded-host", url.host);
  }
  if (!headers.has("x-forwarded-proto") && url.protocol) {
    headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
  }

  const hasBody =
    request.method !== "GET" &&
    request.method !== "HEAD" &&
    request.body !== null;

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: request.signal,
    });

    const responseHeaders = new Headers();
    upstreamResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (
        lower === "set-cookie" ||
        lower === "content-encoding" ||
        lower === "content-length" ||
        HOP_BY_HOP_HEADERS.has(lower)
      ) {
        return;
      }
      responseHeaders.append(key, value);
    });

    // Preserve multiple Set-Cookie headers cleanly
    if (typeof upstreamResponse.headers.getSetCookie === "function") {
      for (const cookie of upstreamResponse.headers.getSetCookie()) {
        responseHeaders.append("Set-Cookie", cookie);
      }
    } else {
      const setCookie = upstreamResponse.headers.get("set-cookie");
      if (setCookie) {
        responseHeaders.append("Set-Cookie", setCookie);
      }
    }

    // Ensure browsers/proxies never serve stale private API responses unless upstream opts in
    if (!responseHeaders.has("cache-control")) {
      responseHeaders.set("Cache-Control", "private, no-store");
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    const message =
      error instanceof Error ? error.message : "Backend proxy request failed";
    return Response.json(
      { success: false, statusCode: 502, message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}

const handler = async ({
  request,
  params,
}: {
  request: Request;
  params: { _splat?: string };
}) => proxyToBackend(request, params._splat ?? "");

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
      PUT: handler,
      PATCH: handler,
      DELETE: handler,
      OPTIONS: handler,
      HEAD: handler,
    },
  },
});
