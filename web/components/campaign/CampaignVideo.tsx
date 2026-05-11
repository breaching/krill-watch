import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    section: "Vidéo · Captain Paul Watson Foundation",
    intro:
      "Vidéo officielle de la Captain Paul Watson Foundation sur cette campagne. krill-watch n'est pas affilié à CPWF - cette vidéo est intégrée à titre de soutien.",
    sourceLabel: "Source CPWF →",
    fallbackTitle: "Vidéo CPWF",
  },
  en: {
    section: "Video · Captain Paul Watson Foundation",
    intro:
      "Official Captain Paul Watson Foundation video on this campaign. krill-watch is not affiliated with CPWF - the video is embedded as a sign of support.",
    sourceLabel: "CPWF source →",
    fallbackTitle: "CPWF video",
  },
} as const;

type Props = {
  locale: Locale;
  youtubeId?: string | null;
  title?: string | null;
  sourceUrl?: string | null;
};

export function CampaignVideo({ locale, youtubeId, title, sourceUrl }: Props) {
  if (!youtubeId) return null;
  const t = STRINGS[locale];
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0`;
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
  const externalUrl = sourceUrl ?? watchUrl;
  const iframeTitle = title ?? t.fallbackTitle;

  return (
    <section
      aria-labelledby="campaign-video-heading"
      className="px-5 max-w-6xl mx-auto py-12"
    >
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="campaign-video-heading"
          className="font-mono uppercase tracking-wider text-xs text-[color:var(--color-text-muted)]"
        >
          {t.section}
        </h2>
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono uppercase tracking-wider text-xs text-[color:var(--color-accent)] hover:underline"
        >
          {t.sourceLabel}
        </a>
      </header>
      {title && (
        <h3 className="text-xl md:text-2xl font-bold tracking-tight mb-3">
          {title}
        </h3>
      )}
      <div className="relative w-full overflow-hidden rounded-2xl border border-[color:var(--color-border)] bg-black aspect-video">
        <iframe
          src={embedUrl}
          title={iframeTitle}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 w-full h-full"
        />
      </div>
      <p className="mt-3 text-xs text-[color:var(--color-text-muted)] leading-relaxed">
        {t.intro}
      </p>
    </section>
  );
}

export default CampaignVideo;
