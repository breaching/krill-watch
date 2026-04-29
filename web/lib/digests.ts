// Weekly transhipment-review digests — Next.js side (P3-T06).
// The Python pipeline emits one HTML file per ISO week under
// output/transhipments_<YYYY>-W<WW>.html; we wrap those in a Next.js
// route so the URL is stable and the chrome (nav, footer, theme) stays
// consistent with the rest of the site.

import { apiBaseUrl } from "@/lib/krill-watch";

export type DigestSummary = {
  isoweek: string; // "2026-W17"
  filename: string;
  size: number;
  generatedAt: string;
};

export type DigestDetail = {
  isoweek: string;
  html: string;
  generatedAt: string;
  size: number;
};

export async function fetchDigestList(limit = 20): Promise<DigestSummary[]> {
  const base = apiBaseUrl();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/digests?limit=${limit}`, {
      next: { revalidate: 600, tags: ["digests-list"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      digests?: Array<{
        isoweek: string;
        filename: string;
        size: number;
        generated_at: string;
      }>;
    };
    if (!Array.isArray(data.digests)) return [];
    return data.digests.map((d) => ({
      isoweek: d.isoweek,
      filename: d.filename,
      size: d.size,
      generatedAt: d.generated_at,
    }));
  } catch {
    return [];
  }
}

export async function fetchDigest(isoweek: string): Promise<DigestDetail | null> {
  const base = apiBaseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/digests/${encodeURIComponent(isoweek)}`, {
      next: { revalidate: 3600, tags: [`digest-${isoweek}`] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      isoweek: string;
      html: string;
      generated_at: string;
      size: number;
    };
    return {
      isoweek: data.isoweek,
      html: data.html,
      generatedAt: data.generated_at,
      size: data.size,
    };
  } catch {
    return null;
  }
}

// ISO week → date range "Apr 21–27" (Monday→Sunday). Used in the index
// list. Only the prefix gets shown — full localisation lives in the
// labels, which the page passes locale-aware text in.
export function isoWeekRange(
  isoweek: string,
  locale: "fr" | "en",
): string {
  const m = isoweek.match(/^(\d{4})-W(\d{2})$/);
  if (!m) return isoweek;
  const year = Number(m[1]);
  const week = Number(m[2]);
  // ISO 8601: week 1 is the week containing the first Thursday of January.
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1) + (week - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return `${fmt.format(monday)}–${fmt.format(sunday)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Tiny defensive HTML scrubber — the digest HTML is rendered by our own
// Jinja2 templates so it is trustworthy by construction, but this keeps
// the door closed if a future template ever pulls in unverified content.
// We strip <script> / <iframe> / <object> / <embed> and any inline
// event handlers. Anything else passes through.
export function scrubDigestHtml(raw: string): string {
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?(?:script|iframe|object|embed|link\s+rel=["']?import)\b[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*"(?:[^"\\]|\\.)*"/gi, "")
    .replace(/\son\w+\s*=\s*'(?:[^'\\]|\\.)*'/gi, "")
    .replace(/javascript:/gi, "");
}
