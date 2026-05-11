import Image from "next/image";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    section: "Vidéo · Captain Paul Watson Foundation",
    intro:
      "Vidéo officielle de la Captain Paul Watson Foundation sur cette campagne. krill-watch n'est pas affilié à CPWF - cette vidéo est intégrée à titre de soutien.",
    sourceLabel: "Source CPWF →",
    fallbackTitle: "Vidéo CPWF",
    playLabel: "Lire la vidéo sur YouTube",
    posterAlt: "Vignette de la vidéo CPWF",
  },
  en: {
    section: "Video · Captain Paul Watson Foundation",
    intro:
      "Official Captain Paul Watson Foundation video on this campaign. krill-watch is not affiliated with CPWF - the video is embedded as a sign of support.",
    sourceLabel: "CPWF source →",
    fallbackTitle: "CPWF video",
    playLabel: "Watch the video on YouTube",
    posterAlt: "CPWF video thumbnail",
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
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
  const externalUrl = sourceUrl ?? watchUrl;
  const posterAlt = title ?? t.posterAlt;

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
      <a
        href={watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.playLabel}
        className="group relative block w-full overflow-hidden rounded-2xl border border-[color:var(--color-border)] bg-black aspect-video focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]"
      >
        <Image
          src={`/posters/${youtubeId}.jpg`}
          alt={posterAlt}
          fill
          sizes="(min-width: 768px) 720px, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="flex items-center justify-center w-20 h-20 rounded-full bg-black/70 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">
            <svg
              viewBox="0 0 24 24"
              width="32"
              height="32"
              fill="white"
              className="translate-x-0.5"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </div>
      </a>
      <p className="mt-3 text-xs text-[color:var(--color-text-muted)] leading-relaxed">
        {t.intro}
      </p>
    </section>
  );
}

export default CampaignVideo;
