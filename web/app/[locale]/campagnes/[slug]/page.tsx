import { notFound } from "next/navigation";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isLocale, type Locale } from "@/lib/i18n";
import {
  CAMPAIGN_SLUGS,
  isCampaignSlug,
  type CampaignSlug,
} from "@/lib/campaigns";
import { CampaignHero } from "@/components/campaign/CampaignHero";
import { CampaignLegalFrame } from "@/components/campaign/CampaignLegalFrame";
import { CampaignFleetList } from "@/components/campaign/CampaignFleetList";
import { CampaignTimeline } from "@/components/campaign/CampaignTimeline";
import { CampaignSeasonCalendar } from "@/components/campaign/CampaignSeasonCalendar";
import {
  CampaignSourcesList,
} from "@/components/campaign/CampaignSourcesList";
import { CampaignVideo } from "@/components/campaign/CampaignVideo";
import { ShareButton } from "@/components/share/ShareButton";
import { SupportCTA } from "@/components/SupportCTA";
import { buildShareTitle } from "@/lib/share-urls";

export const revalidate = 300;

export async function generateStaticParams() {
  return CAMPAIGN_SLUGS.flatMap((slug) =>
    ["fr", "en"].map((locale) => ({ slug, locale })),
  );
}

type CampaignCopy = {
  tag: string;
  title: string;
  titleAccent?: string | null;
  lead: string;
  metric1Label?: string;
  metric1Value?: string;
  metric2Label?: string;
  metric2Value?: string;
  metric3Label?: string;
  metric3Value?: string;
  legalHeading: string;
  legalBody: string;
  seasonMonths?: number[];
  seasonCaption?: string;
  sources: { label: string; url: string; note?: string }[];
  videoYoutubeId?: string;
  videoTitle?: string;
  videoSourceUrl?: string;
};

// Tiny inline parser for the placeholder YAML-frontmatter MDs delivered by
// this task. Real markdown rendering + a proper frontmatter library land
// with P2-T06; for now we only need scalar string fields, an int list,
// and a list of {label,url} pairs. Keeping the parser inline avoids
// pulling gray-matter/remark before they're really needed.
function parseFrontmatter(raw: string): Record<string, unknown> {
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!m) return {};
  const out: Record<string, unknown> = {};
  const lines = m[1].split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) {
      i++;
      continue;
    }
    const kv = line.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) {
      i++;
      continue;
    }
    const [, key, rawValue] = kv;
    const value = rawValue.trim();
    if (value === "") {
      // Possibly a YAML list following on indented `-` lines.
      const items: Record<string, unknown>[] = [];
      let j = i + 1;
      while (j < lines.length && /^\s+- /.test(lines[j])) {
        const itemFirst = lines[j].replace(/^\s+- /, "").trim();
        const item: Record<string, unknown> = {};
        if (itemFirst.includes(":")) {
          const [k1, v1] = itemFirst.split(":");
          item[k1.trim()] = v1.trim();
        }
        let k = j + 1;
        while (k < lines.length && /^\s{4,}[a-zA-Z]/.test(lines[k])) {
          const sub = lines[k].trim().match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
          if (sub) item[sub[1]] = sub[2].trim();
          k++;
        }
        items.push(item);
        j = k;
      }
      out[key] = items;
      i = j;
      continue;
    }
    if (/^[\d,\s]+$/.test(value)) {
      out[key] = value
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n));
    } else {
      out[key] = value.replace(/^"(.*)"$/, "$1");
    }
    i++;
  }
  return out;
}

async function loadCampaignCopy(slug: CampaignSlug, locale: Locale): Promise<CampaignCopy> {
  const absolute = path.join(process.cwd(), "data", "campaigns", `${slug}.${locale}.md`);
  let raw = "";
  try {
    raw = await fs.readFile(absolute, "utf8");
  } catch {
    raw = "";
  }
  const fm = parseFrontmatter(raw);
  return {
    tag: String(fm.tag ?? ""),
    title: String(fm.title ?? ""),
    titleAccent: (fm.titleAccent as string) ?? null,
    lead: String(fm.lead ?? ""),
    metric1Label: fm.metric1Label as string | undefined,
    metric1Value: fm.metric1Value as string | undefined,
    metric2Label: fm.metric2Label as string | undefined,
    metric2Value: fm.metric2Value as string | undefined,
    metric3Label: fm.metric3Label as string | undefined,
    metric3Value: fm.metric3Value as string | undefined,
    legalHeading: String(fm.legalHeading ?? ""),
    legalBody: String(fm.legalBody ?? ""),
    seasonMonths: Array.isArray(fm.seasonMonths)
      ? (fm.seasonMonths as number[])
      : undefined,
    seasonCaption: (fm.seasonCaption as string) ?? undefined,
    sources: Array.isArray(fm.sources)
      ? (fm.sources as { label: string; url: string; note?: string }[])
      : [],
    videoYoutubeId: (fm.videoYoutubeId as string) || undefined,
    videoTitle: (fm.videoTitle as string) || undefined,
    videoSourceUrl: (fm.videoSourceUrl as string) || undefined,
  };
}

export default async function CampaignHubPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  if (!isCampaignSlug(slug)) notFound();
  const typedLocale: Locale = locale;
  const typedSlug: CampaignSlug = slug;

  const copy = await loadCampaignCopy(typedSlug, typedLocale);
  const heroCopy = {
    tag: copy.tag,
    title: copy.title,
    titleAccent: copy.titleAccent,
    lead: copy.lead,
    metric1:
      copy.metric1Label && copy.metric1Value
        ? { label: copy.metric1Label, value: copy.metric1Value }
        : null,
    metric2:
      copy.metric2Label && copy.metric2Value
        ? { label: copy.metric2Label, value: copy.metric2Value }
        : null,
    metric3:
      copy.metric3Label && copy.metric3Value
        ? { label: copy.metric3Label, value: copy.metric3Value }
        : null,
  };

  const siteOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://krill-free.org"
  ).replace(/\/+$/, "");
  const campaignName = (heroCopy.titleAccent
    ? `${heroCopy.title} ${heroCopy.titleAccent}`
    : heroCopy.title
  ).trim();
  const shareContext = {
    kind: "campaign" as const,
    slug: typedSlug,
    url: `${siteOrigin}/${typedLocale}/campagnes/${typedSlug}`,
    title: buildShareTitle(
      { kind: "campaign", campaignName },
      typedLocale,
    ),
  };

  return (
    <>
      <CampaignHero slug={typedSlug} locale={typedLocale} copy={heroCopy} />
      <div className="px-5 max-w-6xl mx-auto -mt-4 flex justify-end">
        <ShareButton context={shareContext} locale={typedLocale} variant="ghost" />
      </div>
      <CampaignLegalFrame
        locale={typedLocale}
        heading={copy.legalHeading}
        body={copy.legalBody}
      />
      <CampaignVideo
        locale={typedLocale}
        youtubeId={copy.videoYoutubeId}
        title={copy.videoTitle}
        sourceUrl={copy.videoSourceUrl}
      />
      <CampaignFleetList slug={typedSlug} locale={typedLocale} />
      <CampaignTimeline slug={typedSlug} locale={typedLocale} />
      <CampaignSeasonCalendar
        slug={typedSlug}
        locale={typedLocale}
        activeMonths={copy.seasonMonths}
        caption={copy.seasonCaption}
      />
      <CampaignSourcesList locale={typedLocale} sources={copy.sources} />
      <div className="px-5 max-w-6xl mx-auto py-12">
        <SupportCTA variant="banner" locale={typedLocale} />
      </div>
    </>
  );
}
