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
      "Aucun hub de campagne ne couvre encore ce navire — l'incident reste lié à la fiche navire.",
  },
  en: {
    heading: "Campaign context",
    cta: "→ Read the full campaign",
    empty:
      "No campaign hub covers this vessel yet — the incident links back to the vessel page only.",
  },
} as const;

const SECTION_PATTERNS: Record<Locale, RegExp[]> = {
  fr: [
    /^##?\s*Pourquoi krill-watch suit cette campagne[\s\S]+?(?=\n##\s|\n# |$)/im,
    /^##?\s*Pourquoi[\s\S]+?(?=\n##\s|\n# |$)/im,
  ],
  en: [
    /^##?\s*Why krill-watch tracks this campaign[\s\S]+?(?=\n##\s|\n# |$)/im,
    /^##?\s*Why[\s\S]+?(?=\n##\s|\n# |$)/im,
  ],
};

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
  // Strip frontmatter so it never leaks into the public copy.
  const body = raw.replace(/^---[\s\S]+?---\s*/m, "");
  for (const re of SECTION_PATTERNS[locale]) {
    const m = body.match(re);
    if (m) return truncateWords(stripHeading(m[0]), 80);
  }
  // Fallback: first non-empty paragraph from the body.
  const para = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p.length > 40 && !p.startsWith("#"));
  return para ? truncateWords(para, 80) : null;
}

function stripHeading(section: string): string {
  return section.replace(/^##?\s*[^\n]+\n/, "").trim();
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
