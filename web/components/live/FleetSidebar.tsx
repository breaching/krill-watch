"use client";

import * as React from "react";
import type { VesselSummary } from "@/lib/krill-watch";
import { cn } from "@/lib/utils";
import {
  AT_RISK_SEVERITIES,
  applyFilter,
  countBySeverity,
  sortBySeverity,
  type FleetBucket,
} from "@/lib/fleet-filtering";
import type { SeverityKey } from "@/lib/tokens";
import { FleetSearchBar } from "./FleetSearchBar";
import { FleetFilters } from "./FleetFilters";
import { FleetRow } from "./FleetRow";
import { SeverityLegend, type SeverityVisibility } from "./SeverityLegend";

export type LayerVisibility = {
  graticule: boolean;
  zones: boolean;
  d1mpa: boolean;
  tracks24h: boolean;
  labels: boolean;
  firms: boolean;
  nasa: boolean;
};

type Locale = "fr" | "en";

type Strings = {
  brandKicker: string;
  brandTitle: string;
  brandSubtitle: string;
  methodologyLink: string;
  legendTitle: string;
  layersTitle: string;
  layers: Record<keyof LayerVisibility, string>;
  search: { placeholder: string; ariaLabel: string; clearLabel: string };
  buckets: Record<FleetBucket, string>;
  severities: Record<SeverityKey, string>;
  empty: string;
  counterAria: (filtered: number, total: number) => string;
};

const STRINGS: Record<Locale, Strings> = {
  fr: {
    brandKicker: "EN DIRECT · krill-watch",
    brandTitle: "Tracker AIS",
    brandSubtitle:
      "Flotte krill et baleinière dans les eaux antarctiques.",
    methodologyLink: "Méthodologie & sources →",
    legendTitle: "Sévérité",
    layersTitle: "Couches",
    layers: {
      graticule: "Grille Lat/Lon",
      zones: "Zones CCAMLR",
      d1mpa: "D1MPA proposée",
      tracks24h: "Traces 24 h",
      labels: "Étiquettes navires",
      firms: "Détections FIRMS (5 j)",
      nasa: "Satellite NASA (J-1)",
    },
    search: {
      placeholder: "Nom, IMO, MMSI, drapeau…",
      ariaLabel: "Rechercher un navire",
      clearLabel: "Effacer la recherche",
    },
    buckets: {
      all: "Tous",
      "at-risk": "À risque",
      live: "Live",
      "in-mpa": "En AMP",
    },
    severities: {
      CRITICAL: "Critique",
      SUSPICIOUS: "Suspect",
      WATCH: "Surveillé",
      CPWF: "CPWF",
      NORMAL: "Normal",
      UNKNOWN: "Inconnu",
    },
    empty: "Aucun navire ne correspond.",
    counterAria: (f, t) => `${f} navires sur ${t}`,
  },
  en: {
    brandKicker: "LIVE · krill-watch",
    brandTitle: "AIS Tracker",
    brandSubtitle:
      "Krill and whaling fleet in Antarctic waters.",
    methodologyLink: "Methodology & sources →",
    legendTitle: "Severity",
    layersTitle: "Layers",
    layers: {
      graticule: "Lat/Lon grid",
      zones: "CCAMLR zones",
      d1mpa: "Proposed D1MPA",
      tracks24h: "24 h tracks",
      labels: "Vessel labels",
      firms: "FIRMS detections (5d)",
      nasa: "NASA satellite (D-1)",
    },
    search: {
      placeholder: "Search name, IMO, MMSI, flag…",
      ariaLabel: "Search vessels",
      clearLabel: "Clear search",
    },
    buckets: {
      all: "All",
      "at-risk": "At-risk",
      live: "Live",
      "in-mpa": "In MPA",
    },
    severities: {
      CRITICAL: "Critical",
      SUSPICIOUS: "Suspicious",
      WATCH: "Watch",
      CPWF: "CPWF",
      NORMAL: "Normal",
      UNKNOWN: "Unknown",
    },
    empty: "No vessels match.",
    counterAria: (f, t) => `${f} of ${t} vessels`,
  },
};

const DEFAULT_SEVERITY_VISIBILITY: SeverityVisibility = {
  CRITICAL: true,
  SUSPICIOUS: true,
  WATCH: true,
  CPWF: true,
  NORMAL: true,
  UNKNOWN: true,
};

type Props = {
  vessels: VesselSummary[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
  layers: LayerVisibility;
  onLayerChange: (next: LayerVisibility) => void;
  // Opacity slider for the NASA GIBS overlay. Only rendered when
  // layers.nasa is true. Range 0..1; the parent owns the value so it can
  // round-trip through the URL.
  nasaOpacity?: number;
  onNasaOpacityChange?: (next: number) => void;
  severityVisibility?: SeverityVisibility;
  onSeverityVisibilityChange?: (next: SeverityVisibility) => void;
  // Controlled-mode filter inputs. When provided, the parent owns the value
  // (used by /live to round-trip ?q + ?bucket through the URL). When omitted,
  // the sidebar keeps its own local state for backward compat.
  searchValue?: string;
  onSearchChange?: (next: string) => void;
  bucket?: FleetBucket;
  onBucketChange?: (next: FleetBucket) => void;
  locale?: Locale;
  className?: string;
};

export function FleetSidebar({
  vessels,
  selectedSlug,
  onSelect,
  layers,
  onLayerChange,
  nasaOpacity,
  onNasaOpacityChange,
  severityVisibility,
  onSeverityVisibilityChange,
  searchValue,
  onSearchChange,
  bucket: bucketProp,
  onBucketChange,
  locale = "fr",
  className,
}: Props) {
  const t = STRINGS[locale];
  const [searchInternal, setSearchInternal] = React.useState("");
  const [bucketInternal, setBucketInternal] = React.useState<FleetBucket>("all");
  const search = searchValue ?? searchInternal;
  const bucket = bucketProp ?? bucketInternal;
  const setSearch = (next: string) => {
    if (onSearchChange) onSearchChange(next);
    else setSearchInternal(next);
  };
  const setBucket = (next: FleetBucket) => {
    if (onBucketChange) onBucketChange(next);
    else setBucketInternal(next);
  };
  const [legendOpen, setLegendOpen] = React.useState(true);
  const [layersOpen, setLayersOpen] = React.useState(true);
  const [internalSeverityVis, setInternalSeverityVis] =
    React.useState<SeverityVisibility>(
      severityVisibility ?? DEFAULT_SEVERITY_VISIBILITY,
    );

  const visibility = severityVisibility ?? internalSeverityVis;
  const setVisibility = (next: SeverityVisibility) => {
    setInternalSeverityVis(next);
    onSeverityVisibilityChange?.(next);
  };

  const counts = React.useMemo(() => countBySeverity(vessels), [vessels]);

  const bucketCounts = React.useMemo(() => {
    const all = vessels.length;
    const atRisk = vessels.filter((v) => AT_RISK_SEVERITIES.has(v.severity))
      .length;
    const now = Date.now();
    const live = vessels.filter((v) => {
      if (!v.last_seen) return false;
      const t = Date.parse(v.last_seen);
      return Number.isFinite(t) && now - t <= 24 * 60 * 60 * 1000;
    }).length;
    const inMpa = vessels.filter((v) =>
      v.current_zones.some((z) => z.startsWith("MPA-")),
    ).length;
    return {
      all,
      "at-risk": atRisk,
      live,
      "in-mpa": inMpa,
    } as Record<FleetBucket, number>;
  }, [vessels]);

  const filtered = React.useMemo(() => {
    const visible = vessels.filter(
      (v) =>
        visibility[
          (v.severity as SeverityKey) in visibility
            ? (v.severity as SeverityKey)
            : "UNKNOWN"
        ],
    );
    return sortBySeverity(applyFilter(visible, { text: search, bucket }));
  }, [vessels, search, bucket, visibility]);

  const total = vessels.length;
  const visibleCount = filtered.length;

  const setLayer = (key: keyof LayerVisibility, next: boolean) =>
    onLayerChange({ ...layers, [key]: next });

  return (
    <aside
      className={cn(
        "fleet-sidebar flex flex-col h-full w-full md:w-[320px] bg-[color:var(--color-surface)] border-r border-[color:var(--color-border)] text-sm",
        className,
      )}
    >
      <div className="flex-1 overflow-y-auto">
        <header className="px-4 py-4 bg-gradient-to-br from-[color:var(--color-info)]/8 to-transparent">
          <div className="flex items-center gap-2 text-[0.65rem] font-mono uppercase tracking-wider">
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-good)] animate-pulse"
            />
            <span className="text-[color:var(--color-good)]">
              {t.brandKicker}
            </span>
          </div>
          <h1 className="mt-1 text-base font-bold tracking-tight text-[color:var(--color-text)]">
            {t.brandTitle}
          </h1>
          <p className="mt-1 text-xs text-[color:var(--color-text-muted)] leading-snug">
            {t.brandSubtitle}
          </p>
          <a
            href={`/${locale}/about#methodology`}
            className="mt-2 inline-block text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
          >
            {t.methodologyLink}
          </a>
        </header>
        <Section
          title={t.legendTitle}
          open={legendOpen}
          onToggle={() => setLegendOpen((o) => !o)}
        >
          <SeverityLegend
            counts={counts}
            visibility={visibility}
            onToggle={(key, next) => setVisibility({ ...visibility, [key]: next })}
            labels={t.severities}
            legendTitle=""
            className="px-3 pb-3"
          />
        </Section>

        <Section
          title={t.layersTitle}
          open={layersOpen}
          onToggle={() => setLayersOpen((o) => !o)}
        >
          <ul className="space-y-1 px-3 pb-3 font-mono text-[0.72rem] uppercase tracking-wider">
            {(Object.keys(layers) as Array<keyof LayerVisibility>).map((k) => (
              <li key={k}>
                <label className="flex items-center gap-2 cursor-pointer select-none px-1 py-1 rounded-sm hover:bg-[color:var(--color-surface-2)]">
                  <input
                    type="checkbox"
                    checked={layers[k]}
                    onChange={(e) => setLayer(k, e.target.checked)}
                    className="accent-[color:var(--color-accent)]"
                  />
                  <span className="text-[color:var(--color-text)]">
                    {t.layers[k]}
                  </span>
                </label>
                {k === "nasa" && layers.nasa && onNasaOpacityChange ? (
                  <div className="flex items-center gap-2 px-1 py-1 pl-6">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={typeof nasaOpacity === "number" ? nasaOpacity : 0.6}
                      onChange={(e) => onNasaOpacityChange(Number(e.target.value))}
                      aria-label={
                        locale === "fr"
                          ? "Opacité du calque NASA"
                          : "NASA layer opacity"
                      }
                      className="flex-1 accent-[color:var(--color-info)]"
                    />
                    <span className="text-[0.65rem] tabular-nums text-[color:var(--color-text-muted)] w-9 text-right">
                      {Math.round(((typeof nasaOpacity === "number" ? nasaOpacity : 0.6) * 100))}%
                    </span>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>

        <div className="px-3 py-3 border-t border-[color:var(--color-border)] space-y-3">
          <FleetSearchBar
            value={search}
            onChange={setSearch}
            placeholder={t.search.placeholder}
            ariaLabel={t.search.ariaLabel}
            clearLabel={t.search.clearLabel}
          />
          <FleetFilters
            value={bucket}
            onChange={setBucket}
            labels={t.buckets}
            counts={bucketCounts}
          />
          <div
            className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] tabular-nums"
            aria-live="polite"
            aria-label={t.counterAria(visibleCount, total)}
          >
            {visibleCount} / {total}
          </div>
        </div>

        <ul role="listbox" className="border-t border-[color:var(--color-border)]">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-[color:var(--color-text-muted)] text-center text-xs">
              {t.empty}
            </li>
          ) : (
            filtered.map((v) => (
              <FleetRow
                key={v.slug}
                vessel={v}
                active={v.slug === selectedSlug}
                onSelect={(slug) =>
                  onSelect(slug === selectedSlug ? null : slug)
                }
                locale={locale}
              />
            ))
          )}
        </ul>
      </div>
    </aside>
  );
}

function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[color:var(--color-border)] first:border-t-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-3 py-2 text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] focus-visible:outline-none focus-visible:bg-[color:var(--color-surface-2)]"
      >
        <span>{title}</span>
        <span aria-hidden="true" className="opacity-70">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open ? children : null}
    </section>
  );
}

export default FleetSidebar;
