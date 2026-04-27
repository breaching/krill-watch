import { fetchLiveStats, watchUrl } from "@/lib/krill-watch";
import { getDict, type Locale } from "@/lib/i18n";

// Embeds the krill-watch dashboard (the Python FastAPI app serving the
// MapLibre SPA at /) inside an iframe. The iframe is only rendered if
// (a) NEXT_PUBLIC_KRILL_WATCH_API / KRILL_WATCH_API is configured AND
// (b) the API responds — otherwise we render a friendly "not connected"
// card with launch instructions.
//
// Same-origin is not required (the krill-watch FastAPI app does not set
// X-Frame-Options DENY by default), but in production a CSP frame-ancestors
// header may be needed if the krill-watch instance lives on a different
// domain than the campaign site.

export async function LiveMapEmbed({ locale }: { locale: Locale }) {
  const t = getDict(locale).vessels;
  const url = watchUrl();
  const reachable = (await fetchLiveStats()) !== null;

  const isConfigured =
    Boolean(process.env.KRILL_WATCH_API) ||
    Boolean(process.env.NEXT_PUBLIC_KRILL_WATCH_API);

  if (!isConfigured || !reachable) {
    return (
      <div className="card p-6 mt-10 bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
        <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-2">
          ⚠ {t.embedNotConnectedTitle}
        </p>
        <p className="text-base text-[color:var(--color-text-muted)] max-w-3xl">
          {t.embedNotConnectedBody}
        </p>
        <a
          href="https://github.com/breaching/krill-watch#one-command-launch-osint-api--campaign-site-both-at-once"
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost mt-5 text-sm"
        >
          {t.embedCta}
        </a>
      </div>
    );
  }

  return (
    <figure className="mt-10">
      <figcaption className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div>
          <p className="text-xs uppercase tracking-wider text-[color:var(--color-info)]">
            {t.embedTitle}
          </p>
          <p className="text-sm text-[color:var(--color-text-muted)] mt-1 max-w-3xl">
            {t.embedBody}
          </p>
        </div>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost text-xs"
          aria-label={t.embedFullscreen}
        >
          {t.embedFullscreen}
        </a>
      </figcaption>
      <div className="card p-1 overflow-hidden">
        <iframe
          src={url}
          title="krill-watch live dashboard"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="geolocation; clipboard-write"
          className="w-full rounded-[10px] block"
          style={{ height: "min(80vh, 720px)", minHeight: "480px", border: 0 }}
        />
      </div>
    </figure>
  );
}
