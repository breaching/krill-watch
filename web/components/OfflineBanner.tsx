import { type Locale, getDict } from "@/lib/i18n";

// Used when the OSINT API is unset or unreachable. Beats returning null
// silently - operators (and curious visitors) deserve to know the live feed
// is out, not be left wondering why the dashboard is empty.
export function OfflineBanner({ locale }: { locale: Locale }) {
  const t = getDict(locale).states;
  return (
    <div
      role="status"
      className="card card-static p-4 mt-10 flex items-center gap-3"
      style={{
        borderColor:
          "color-mix(in srgb, var(--color-warn) 35%, var(--color-border))",
        background: "color-mix(in srgb, var(--color-warn) 4%, transparent)",
      }}
    >
      <span
        aria-hidden="true"
        className="inline-block w-2 h-2 rounded-full"
        style={{ background: "var(--color-warn)" }}
      />
      <p className="text-sm text-[color:var(--color-text-muted)]">
        <span className="text-[color:var(--color-warn)] font-mono uppercase tracking-wider text-xs mr-2">
          {locale === "fr" ? "Hors-ligne" : "Offline"}
        </span>
        {t.offline}
      </p>
    </div>
  );
}
