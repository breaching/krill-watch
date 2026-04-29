import { ImageResponse } from "next/og";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isCampaignSlug, CAMPAIGNS } from "@/lib/campaigns";
import {
  OG_HEIGHT,
  OG_WIDTH,
  renderCampaignOg,
  renderFallbackOg,
} from "@/lib/og-image-renderer";

// Note: edge runtime can't read the local data/campaigns/ markdown files
// (no fs access). This route runs on Node.js so the brief copy-fetch is
// straightforward; the response is still cached aggressively.
export const runtime = "nodejs";
export const revalidate = 3600;

type RouteContext = { params: Promise<{ slug: string }> };

type CampaignCopy = { tag: string; title: string; lead: string };

async function loadCopy(
  slug: string,
  locale: "fr" | "en",
): Promise<CampaignCopy | null> {
  const file = path.join(
    process.cwd(),
    "data",
    "campaigns",
    `${slug}.${locale}.md`,
  );
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  const fields: Record<string, string> = {};
  for (const line of lines) {
    const kv = line.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    fields[kv[1]] = value;
  }
  if (!fields.tag || !fields.title || !fields.lead) return null;
  return {
    tag: fields.tag,
    title: fields.titleAccent
      ? `${fields.title} ${fields.titleAccent}`.replace(/\s+/g, " ").trim()
      : fields.title,
    lead: fields.lead.length > 220 ? `${fields.lead.slice(0, 217)}…` : fields.lead,
  };
}

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const localeParam = url.searchParams.get("locale");
  const locale: "fr" | "en" = localeParam === "fr" ? "fr" : "en";

  if (!isCampaignSlug(slug)) {
    return new ImageResponse(renderFallbackOg(), {
      width: OG_WIDTH,
      height: OG_HEIGHT,
    });
  }

  const campaign = CAMPAIGNS[slug];
  const copy = await loadCopy(slug, locale);

  const tree = copy
    ? renderCampaignOg(campaign, copy, locale)
    : renderFallbackOg();

  return new ImageResponse(tree, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    headers: {
      "cache-control": copy
        ? "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400"
        : "public, max-age=60",
    },
  });
}
