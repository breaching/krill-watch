import Link from "next/link";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CampaignSlug } from "@/lib/campaigns";
import type { Locale } from "@/lib/i18n";

type Props = {
  campaignSlug: CampaignSlug | null;
  locale: Locale;
};

const STRINGS = {
  fr: {
    heading: "Contexte campagne",
    cta: "→ Voir la campagne complète",
    empty:
      "Aucun hub de campagne ne couvre encore ce navire - l'incident reste lié à la fiche navire.",
  },
  en: {
    heading: "Campaign context",
    cta: "→ Read the full campaign",
    empty:
      "No campaign hub covers this vessel yet - the incident links back to the vessel page only.",
  },
} as const;

// First entry is the canonical heading per locale; second is a softer
// fallback (any heading starting with "Why" / "Pourquoi"). Headings are
// matched via `(^|\n)##` so we don't need the regex `m` flag - which
// previously made `$` match before every `\n` and tricked the lazy
// quantifier into stopping after the heading line.
const SECTION_HEADERS: Record<Locale, RegExp[]> = {
  fr: [
    /(^|\n)##?\s*Pourquoi krill-watch suit cette campagne[^\n]*\n/i,
    /(^|\n)##?\s*Pourquoi[^\n]*\n/i,
  ],
  en: [
    /(^|\n)##?\s*Why krill-watch tracks this campaign[^\n]*\n/i,
    /(^|\n)##?\s*Why[^\n]*\n/i,
  ],
};

// Boundary that closes a section: the next H1/H2 heading.
const SECTION_BOUNDARY = /\n#{1,2}\s/;

async function loadCampaignBlurb(
  slug: CampaignSlug,
  locale: Locale,
): Promise<string | null> {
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
  // Normalise CRLF → LF: the campaign files are committed with Windows
  // line endings and that broke regex anchoring downstream.
  const normalised = raw.replace(/\r\n/g, "\n");
  // Strip frontmatter so it never leaks into the public copy.
  const body = normalised.replace(/^---[\s\S]+?---\s*/m, "");

  // Two-step extraction: locate the heading, then take everything up to
  // the next heading. Doing it in one regex with `[\s\S]+?(?=...|$)` and
  // the `m` flag is brittle because `$` matches before every newline.
  for (const headerRe of SECTION_HEADERS[locale]) {
    const headerMatch = body.match(headerRe);
    if (!headerMatch) continue;
    const start = (headerMatch.index ?? 0) + headerMatch[0].length;
    const remaining = body.slice(start);
    const endMatch = remaining.match(SECTION_BOUNDARY);
    const sectionBody = (endMatch ? remaining.slice(0, endMatch.index) : remaining).trim();
    if (sectionBody.length === 0) continue;
    return truncateWords(sectionBody, 80);
  }

  // Fallback: first non-empty paragraph that isn't a heading.
  const para = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p.length > 40 && !p.startsWith("#"));
  return para ? truncateWords(para, 80) : null;
}

function truncateWords(text: string, words: number): string {
  const tokens = text.split(/\s+/);
  if (tokens.length <= words) return text;
  return `${tokens.slice(0, words).join(" ")}…`;
}

export async function IncidentContext({ campaignSlug, locale }: Props) {
  const t = STRINGS[locale];
  if (!campaignSlug) {
    return (
      <section className="rounded-2xl border border-[color:var(--color-border)] p-6 bg-[color:var(--color-surface)]">
        <h2 className="text-lg font-bold tracking-tight mb-2">{t.heading}</h2>
        <p className="text-sm text-[color:var(--color-text-muted)]">{t.empty}</p>
      </section>
    );
  }

  const blurb = await loadCampaignBlurb(campaignSlug, locale);

  return (
    <section className="rounded-2xl border border-[color:var(--color-border)] p-6 bg-[color:var(--color-surface)]">
      <h2 className="text-lg font-bold tracking-tight mb-3">{t.heading}</h2>
      {blurb && (
        <p className="text-sm leading-relaxed mb-4 text-[color:var(--color-text)]">
          {blurb}
        </p>
      )}
      <Link
        href={`/${locale}/campagnes/${campaignSlug}`}
        className="inline-block text-sm font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
      >
        {t.cta}
      </Link>
    </section>
  );
}

export default IncidentContext;
