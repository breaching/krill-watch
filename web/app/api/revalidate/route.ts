import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

// Webhook called by the Python pipeline (server/services/incident_emitter.py)
// when an incident is upserted. It nukes the ISR cache for both locale
// variants of /incident/<slug> so the next visitor sees the fresh row.
//
// Body: { slug: string, secret: string }
// Auth: shared secret in env KRILL_REVALIDATE_SECRET. The Python side reads
// the same env var. Configure both sides via .env.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Payload = {
  slug?: string;
  secret?: string;
  // Optional: revalidate a specific tag instead of (or in addition to) the
  // path-based revalidation. Useful for the future incident list page.
  tag?: string;
};

export async function POST(request: Request) {
  const expected = process.env.KRILL_REVALIDATE_SECRET;
  if (!expected) {
    return NextResponse.json(
      { error: "revalidate secret not configured" },
      { status: 500 },
    );
  }

  let body: Payload;
  try {
    body = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (body.secret !== expected) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const revalidatedPaths: string[] = [];
  if (body.slug) {
    for (const locale of ["fr", "en"] as const) {
      const path = `/${locale}/incident/${body.slug}`;
      revalidatePath(path);
      revalidatedPaths.push(path);
    }
  }
  if (body.tag) {
    revalidateTag(body.tag);
  }

  return NextResponse.json({
    revalidated: true,
    paths: revalidatedPaths,
    tag: body.tag ?? null,
  });
}
