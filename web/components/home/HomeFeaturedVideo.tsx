import Link from "next/link";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    eyebrow: "Vidéo · Captain Paul Watson Foundation",
    title:
      "Mars 2026 — le M/V Bandero affronte un chalutier Aker en Antarctique.",
    body:
      "Ce que la Captain Paul Watson Foundation a mis en image cette saison contre la pêche industrielle au krill. krill-watch est un projet de fan, indépendant, pas affilié à CPWF — cette vidéo est intégrée à titre de soutien, pour situer ce que l'outil documente côté données.",
    cta: "Suivre la campagne krill →",
    source: "Source CPWF →",
    iframeFallback: "Vidéo Captain Paul Watson Foundation — Krill Wars",
  },
  en: {
    eyebrow: "Video · Captain Paul Watson Foundation",
    title:
      "March 2026 — the M/V Bandero confronts an Aker krill trawler in Antarctica.",
    body:
      "What the Captain Paul Watson Foundation put on camera this season against industrial krill fishing. krill-watch is an independent fan project, not affiliated with CPWF — the video is embedded as support, to anchor what the tool documents on the data side.",
    cta: "Follow the krill campaign →",
    source: "CPWF source →",
    iframeFallback: "Captain Paul Watson Foundation video — Krill Wars",
  },
} as const;

const YOUTUBE_ID = "vTOUfMZ4o3Y";
const SOURCE_URL = "https://www.paulwatsonfoundation.org/operation-krill-wars/";

export function HomeFeaturedVideo({ locale }: { locale: Locale }) {
  const t = STRINGS[locale];
  const embedUrl = `https://www.youtube-nocookie.com/embed/${YOUTUBE_ID}?rel=0`;
  const watchUrl = `https://www.youtube.com/watch?v=${YOUTUBE_ID}`;

  return (
    <section
      aria-labelledby="home-featured-video-heading"
      className="px-5 max-w-6xl mx-auto py-12 md:py-16"
    >
      <div className="grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-center">
        <div className="relative w-full overflow-hidden rounded-2xl border border-[color:var(--color-border)] bg-black aspect-video">
          <iframe
            src={embedUrl}
            title={t.iframeFallback}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 w-full h-full"
          />
        </div>
        <div>
          <p className="font-mono uppercase tracking-wider text-xs text-[color:var(--color-accent)] mb-3">
            {t.eyebrow}
          </p>
          <h2
            id="home-featured-video-heading"
            className="text-2xl md:text-3xl font-bold tracking-tight leading-tight mb-4"
          >
            {t.title}
          </h2>
          <p className="text-[color:var(--color-text-muted)] leading-relaxed mb-5">
            {t.body}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono uppercase tracking-wider">
            <Link
              href={`/${locale}/campagnes/krill`}
              className="text-[color:var(--color-accent)] hover:underline"
            >
              {t.cta}
            </Link>
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
            >
              {t.source}
            </a>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
            >
              YouTube ↗
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HomeFeaturedVideo;
