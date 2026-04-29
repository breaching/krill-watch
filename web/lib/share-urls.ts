// Social share intent URL builder + canonical share-context model
// (P3-T04). The same ShareContext is consumed by ShareButton on incident
// pages, vessel pages, and campaign hubs — each call site builds the
// context once with full title/url/hashtags, then the menu derives the
// per-network intent URLs from there.

export type ShareKind = "incident" | "vessel" | "campaign";

export type ShareContext = {
  kind: ShareKind;
  slug: string;
  url: string; // canonical, absolute URL of the content
  title: string; // pre-formatted human-readable copy
  hashtags?: string[]; // without '#', e.g. ["krillwatch", "OSINT"]
};

const DEFAULT_HASHTAGS: Record<ShareKind, string[]> = {
  incident: ["krillwatch", "OSINT", "IUUfishing"],
  vessel: ["krillwatch", "OSINT"],
  campaign: ["krillwatch", "CPWF", "OceanProtection"],
};

export function defaultHashtags(ctx: ShareContext): string[] {
  return ctx.hashtags?.length ? ctx.hashtags : DEFAULT_HASHTAGS[ctx.kind];
}

function asHashtagBlock(tags: string[]): string {
  return tags.map((t) => `#${t.replace(/^#/, "")}`).join(" ");
}

export function tweetIntent(ctx: ShareContext): string {
  const tags = defaultHashtags(ctx);
  const url = new URL("https://twitter.com/intent/tweet");
  url.searchParams.set("text", ctx.title);
  url.searchParams.set("url", ctx.url);
  if (tags.length) url.searchParams.set("hashtags", tags.join(","));
  return url.toString();
}

export function blueskyIntent(ctx: ShareContext): string {
  // Bluesky's compose intent doesn't take a separate url field; we
  // append the canonical URL + hashtags into the body so they survive
  // crossposting.
  const tags = defaultHashtags(ctx);
  const text = `${ctx.title}\n\n${ctx.url}${tags.length ? `\n\n${asHashtagBlock(tags)}` : ""}`;
  const url = new URL("https://bsky.app/intent/compose");
  url.searchParams.set("text", text);
  return url.toString();
}

export function mastodonIntent(
  ctx: ShareContext,
  instanceUrl: string,
): string {
  // instanceUrl is required for Mastodon since each user picks their
  // own instance. The caller (ShareMenu) prompts for it and persists
  // it in localStorage.
  const tags = defaultHashtags(ctx);
  const text = `${ctx.title}\n\n${ctx.url}${tags.length ? `\n\n${asHashtagBlock(tags)}` : ""}`;
  const base = instanceUrl.replace(/\/+$/, "");
  const url = new URL(`${base}/share`);
  url.searchParams.set("text", text);
  return url.toString();
}

export function linkedInIntent(ctx: ShareContext): string {
  // LinkedIn's classic share intent — only takes a URL. Nice to have
  // for journalists / NGOs sharing into professional feeds.
  const url = new URL("https://www.linkedin.com/sharing/share-offsite/");
  url.searchParams.set("url", ctx.url);
  return url.toString();
}

export function ogImageUrl(ctx: ShareContext): string {
  return `/api/og/${ctx.kind}/${encodeURIComponent(ctx.slug)}`;
}

export type ShareTitleArgs = {
  kind: ShareKind;
  vesselName?: string;
  vesselFlag?: string | null;
  zoneCode?: string | null;
  campaignName?: string;
  headline?: string;
};

const TITLE_TEMPLATES = {
  fr: {
    incident: ({ headline }: ShareTitleArgs) =>
      headline
        ? `⚠ ${headline} — suivi via krill-watch`
        : "⚠ Nouvelle violation détectée — krill-watch",
    vessel: ({ vesselName, vesselFlag }: ShareTitleArgs) =>
      vesselName
        ? `📡 ${vesselName}${vesselFlag ? ` (${vesselFlag})` : ""} — dossier complet sur krill-watch`
        : "📡 Navire suivi par krill-watch",
    campaign: ({ campaignName }: ShareTitleArgs) =>
      campaignName
        ? `🌊 Campagne ${campaignName} — krill-watch (Captain Paul Watson Foundation)`
        : "🌊 Campagne CPWF — krill-watch",
  },
  en: {
    incident: ({ headline }: ShareTitleArgs) =>
      headline
        ? `⚠ ${headline} — tracked via krill-watch`
        : "⚠ New violation detected — krill-watch",
    vessel: ({ vesselName, vesselFlag }: ShareTitleArgs) =>
      vesselName
        ? `📡 ${vesselName}${vesselFlag ? ` (${vesselFlag})` : ""} — full dossier on krill-watch`
        : "📡 Vessel tracked by krill-watch",
    campaign: ({ campaignName }: ShareTitleArgs) =>
      campaignName
        ? `🌊 Campaign tracker: ${campaignName} — krill-watch (Captain Paul Watson Foundation)`
        : "🌊 CPWF campaign tracker — krill-watch",
  },
} as const;

export function buildShareTitle(
  args: ShareTitleArgs,
  locale: "fr" | "en",
): string {
  return TITLE_TEMPLATES[locale][args.kind](args);
}
