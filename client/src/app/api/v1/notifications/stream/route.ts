import { NextRequest } from "next/server";
import { ENV } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const scope = request.nextUrl.searchParams.get("scope") || "user";
  const cookieHeader = request.headers.get("cookie") || "";

  const upstreamUrl = `${ENV.backendApiUrl}/notifications/stream?scope=${encodeURIComponent(
    scope
  )}`;

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        cookie: cookieHeader,
        accept: "text/event-stream",
      },
      cache: "no-store",
      signal: request.signal,
    });

    if (!upstreamResponse.ok || !upstreamResponse.body) {
      return new Response(
        JSON.stringify({
          success: false,
          statusCode: upstreamResponse.status || 502,
          message: "Unable to connect to notification stream",
        }),
        {
          status: upstreamResponse.status || 502,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const upstreamReader = upstreamResponse.body.getReader();
    let controllerClosed = false;

    const onAbort = () => {
      upstreamReader.cancel().catch(() => {});
    };
    request.signal.addEventListener("abort", onAbort, { once: true });

    const closeSafely = (
      controller: ReadableStreamDefaultController<Uint8Array>
    ) => {
      if (controllerClosed) return;
      controllerClosed = true;
      request.signal.removeEventListener("abort", onAbort);
      try {
        controller.close();
      } catch {
        // Stream already closed or cancelled
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (controllerClosed || request.signal.aborted) {
          await upstreamReader.cancel().catch(() => {});
          closeSafely(controller);
          return;
        }

        try {
          const { done, value } = await upstreamReader.read();
          if (done || controllerClosed || request.signal.aborted) {
            closeSafely(controller);
            return;
          }
          if (value) {
            controller.enqueue(value);
          }
        } catch {
          // Upstream closed abruptly (e.g. backend restart / ECONNRESET / abort).
          // End the stream cleanly so Next.js does not throw "failed to pipe response"
          // and the browser EventSource reconnects automatically.
          closeSafely(controller);
        }
      },
      async cancel() {
        controllerClosed = true;
        request.signal.removeEventListener("abort", onAbort);
        await upstreamReader.cancel().catch(() => {});
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    const message =
      error instanceof Error ? error.message : "Notification stream error";
    return new Response(
      JSON.stringify({ success: false, statusCode: 502, message }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
