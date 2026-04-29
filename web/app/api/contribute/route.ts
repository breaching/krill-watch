import { NextResponse } from "next/server";

// Same-origin proxy to the FastAPI POST /api/contributions. Front-end
// hits this route to avoid CORS + to keep the OSINT API origin private
// (the browser only sees krill-watch.org, never the OSINT box).
//
// We re-stream multipart/form-data as-is. Body and headers (except host)
// pass through unchanged so the photo binary stays untouched.

export const runtime = "nodejs";
// Files stream — never try to cache.
export const dynamic = "force-dynamic";

function backendBase(): string | null {
  const raw =
    process.env.KRILL_WATCH_API ?? process.env.NEXT_PUBLIC_KRILL_WATCH_API ?? "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed || null;
}

export async function POST(request: Request) {
  const base = backendBase();
  if (!base) {
    return NextResponse.json(
      { error: "OSINT API not configured" },
      { status: 503 },
    );
  }

  const url = `${base}/api/contributions`;
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return NextResponse.json(
      { error: "expected multipart/form-data" },
      { status: 415 },
    );
  }

  // Re-encode the form data so we don't rely on Node passing the request
  // body stream straight through (next/edge's fetch impl varies).
  const incoming = await request.formData();
  const out = new FormData();
  for (const [key, value] of incoming.entries()) {
    if (value instanceof File) {
      out.append(key, value, value.name);
    } else {
      out.append(key, value);
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      body: out,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `OSINT API unreachable: ${(err as Error).message}` },
      { status: 502 },
    );
  }

  const text = await upstream.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = { error: text || "upstream did not return JSON" };
  }
  return NextResponse.json(body, { status: upstream.status });
}
