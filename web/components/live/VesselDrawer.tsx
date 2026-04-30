"use client";

import * as React from "react";
import { Drawer, Tabs, Button } from "@/components/ui";
import { Flag } from "@/components/Flag";
import { severityHex, type SeverityKey } from "@/lib/tokens";
import {
  VesselIdentityTab,
  type VesselIdentity,
} from "./tabs/VesselIdentityTab";
import {
  VesselActivityTab,
  type FishingHourPoint,
} from "./tabs/VesselActivityTab";
import {
  VesselAlertsTab,
  type VesselAlert,
} from "./tabs/VesselAlertsTab";
import {
  VesselIncidentsTab,
  type VesselIncident,
} from "./tabs/VesselIncidentsTab";
import {
  VesselClosuresTab,
  type VesselClosure,
} from "./tabs/VesselClosuresTab";
import {
  VesselEventLogTab,
  type VesselLogEvent,
} from "./tabs/VesselEventLogTab";

type Locale = "fr" | "en";

// Runtime shape returned by /api/vessels/<slug>. The minimal shared type in
// web/lib/krill-watch.ts is read-only for this task — we extend it locally to
// expose profile / closures fields the legacy frontend already consumes.
type DrawerVesselDetail = {
  summary: {
    slug: string;
    name: string;
    imo: string | null;
    mmsi: string | null;
    flag: string | null;
    operator?: string | null;
    registered_owner?: string | null;
    vessel_type?: string | null;
    severity: string;
    current_zones: string[];
    last_position: { lat: number; lon: number; ts: string } | null;
    last_seen: string | null;
    friendly: boolean;
    ownership_pending?: boolean;
  };
  profile?: {
    identity?: VesselIdentity | null;
    activity?: {
      fishing_hours_7d?: number | null;
      fishing_hours_24h_series?: FishingHourPoint[] | null;
      sog_knots?: number | null;
      cog_deg?: number | null;
    } | null;
    alerts?: VesselAlert[];
  };
  events?: VesselLogEvent[];
  incidents?: VesselIncident[];
  relevant_closures?: VesselClosure[];
};

type TabId =
  | "identity"
  | "activity"
  | "alerts"
  | "incidents"
  | "closures"
  | "events";

type Props = {
  slug: string | null;
  apiBase: string;
  onClose: () => void;
  onAlertClick?: (lat: number, lon: number) => void;
  locale?: Locale;
};

const STRINGS: Record<Locale, {
  ariaLabel: string;
  close: string;
  copyLink: string;
  copied: string;
  openDossier: string;
  loading: string;
  errorTitle: string;
  errorBody: string;
  retry: string;
  tabs: Record<TabId, string>;
}> = {
  fr: {
    ariaLabel: "Détails du navire",
    close: "Fermer",
    copyLink: "Copier le lien",
    copied: "Lien copié ✓",
    openDossier: "Ouvrir le dossier complet →",
    loading: "Chargement…",
    errorTitle: "Détails indisponibles",
    errorBody: "Le service OSINT est injoignable. Réessaye plus tard.",
    retry: "Réessayer",
    tabs: {
      identity: "Identité",
      activity: "Activité",
      alerts: "Alertes",
      incidents: "Incidents",
      closures: "Fermetures",
      events: "Journal",
    },
  },
  en: {
    ariaLabel: "Vessel details",
    close: "Close",
    copyLink: "Copy link",
    copied: "Link copied ✓",
    openDossier: "Open full dossier →",
    loading: "Loading…",
    errorTitle: "Details unavailable",
    errorBody: "The OSINT service is unreachable. Try again later.",
    retry: "Retry",
    tabs: {
      identity: "Identity",
      activity: "Activity",
      alerts: "Alerts",
      incidents: "Incidents",
      closures: "Closures",
      events: "Event log",
    },
  },
};

const TAB_ORDER: TabId[] = [
  "identity",
  "activity",
  "alerts",
  "incidents",
  "closures",
  "events",
];

function severityKey(s: string | null | undefined): SeverityKey {
  if (s === "CRITICAL" || s === "SUSPICIOUS" || s === "WATCH" || s === "CPWF" || s === "NORMAL") {
    return s;
  }
  return "UNKNOWN";
}

async function fetchDetail(
  apiBase: string,
  slug: string,
  signal: AbortSignal,
): Promise<DrawerVesselDetail> {
  const trimmed = apiBase.replace(/\/+$/, "");
  const res = await fetch(`${trimmed}/api/vessels/${slug}`, {
    signal,
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DrawerVesselDetail;
}

export function VesselDrawer({
  slug,
  apiBase,
  onClose,
  onAlertClick,
  locale = "fr",
}: Props) {
  const t = STRINGS[locale];
  const [data, setData] = React.useState<DrawerVesselDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<TabId>("identity");
  const [copied, setCopied] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    if (!slug) {
      setData(null);
      setError(null);
      return;
    }
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);
    setTab("identity");
    fetchDetail(apiBase, slug, ac.signal)
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === "AbortError") return;
        setError(t.errorBody);
        setLoading(false);
      });
    return () => ac.abort();
  }, [slug, apiBase, reloadKey, t.errorBody]);

  const open = slug != null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      width={420}
      ariaLabel={t.ariaLabel}
    >
      <Header
        data={data}
        loading={loading}
        onClose={onClose}
        closeLabel={t.close}
      />
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <SkeletonBody label={t.loading} />
        ) : error ? (
          <ErrorBody
            title={t.errorTitle}
            body={t.errorBody}
            retryLabel={t.retry}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        ) : data ? (
          <div className="px-4 pb-4">
            <Tabs value={tab} onChange={(v) => setTab(v as TabId)}>
              <Tabs.List
                aria-label={t.ariaLabel}
                className="overflow-x-auto sticky top-0 bg-[color:var(--color-surface)] z-[1]"
              >
                {TAB_ORDER.map((id) => (
                  <Tabs.Trigger key={id} value={id} className="whitespace-nowrap">
                    {t.tabs[id]}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              <Tabs.Content value="identity">
                <VesselIdentityTab
                  data={{ identity: data.profile?.identity, summary: data.summary }}
                  locale={locale}
                />
              </Tabs.Content>
              <Tabs.Content value="activity">
                <VesselActivityTab
                  data={{
                    summary: {
                      last_seen: data.summary.last_seen,
                      last_position: data.summary.last_position,
                      current_zones: data.summary.current_zones,
                      mmsi: data.summary.mmsi,
                    },
                    activity: data.profile?.activity,
                  }}
                  locale={locale}
                />
              </Tabs.Content>
              <Tabs.Content value="alerts">
                <VesselAlertsTab
                  alerts={data.profile?.alerts ?? []}
                  locale={locale}
                  onAlertClick={onAlertClick}
                />
              </Tabs.Content>
              <Tabs.Content value="incidents">
                <VesselIncidentsTab
                  incidents={data.incidents ?? []}
                  locale={locale}
                />
              </Tabs.Content>
              <Tabs.Content value="closures">
                <VesselClosuresTab
                  closures={data.relevant_closures ?? []}
                  locale={locale}
                />
              </Tabs.Content>
              <Tabs.Content value="events">
                <VesselEventLogTab
                  events={data.events ?? []}
                  locale={locale}
                />
              </Tabs.Content>
            </Tabs>
          </div>
        ) : null}
      </div>
      <Footer
        slug={slug}
        locale={locale}
        copied={copied}
        copyLabel={t.copyLink}
        copiedLabel={t.copied}
        dossierLabel={t.openDossier}
        onCopy={async () => {
          if (!slug) return;
          const url = `${typeof window !== "undefined" ? window.location.origin : ""}/${locale}/live/v/${slug}`;
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          } catch {
            // clipboard blocked — fail silently rather than crashing the drawer
          }
        }}
      />
    </Drawer>
  );
}

function Header({
  data,
  loading,
  onClose,
  closeLabel,
}: {
  data: DrawerVesselDetail | null;
  loading: boolean;
  onClose: () => void;
  closeLabel: string;
}) {
  const sev = severityKey(data?.summary.severity);
  const color = severityHex[sev];
  return (
    <div
      className="sticky top-0 z-[2] bg-[color:var(--color-surface)] border-b border-[color:var(--color-border)] px-4 py-3 flex items-center gap-3"
      style={{ boxShadow: "0 1px 0 rgba(0,0,0,0.2)" }}
    >
      {data ? (
        <Flag code={data.summary.flag} size="lg" />
      ) : (
        <div className="w-7 h-5 rounded-sm bg-[color:var(--color-surface-2)] animate-pulse" />
      )}
      <div className="flex-1 min-w-0">
        <h2 className="text-base font-bold truncate text-[color:var(--color-text)]">
          {data?.summary.name ??
            (loading ? "…" : "")}
        </h2>
        <p className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] truncate">
          {data?.summary.imo ? `IMO ${data.summary.imo}` : ""}
          {data?.summary.imo && data?.summary.mmsi ? " · " : ""}
          {data?.summary.mmsi ? `MMSI ${data.summary.mmsi}` : ""}
        </p>
      </div>
      {data ? (
        <span
          className="text-[0.65rem] font-mono uppercase tracking-wider px-2 py-1 rounded border whitespace-nowrap"
          style={{
            color,
            borderColor: `color-mix(in srgb, ${color} 50%, transparent)`,
            background: `color-mix(in srgb, ${color} 10%, transparent)`,
          }}
        >
          {data.summary.severity}
        </span>
      ) : null}
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="ml-1 inline-flex items-center justify-center w-8 h-8 rounded-md text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]"
      >
        ×
      </button>
    </div>
  );
}

function Footer({
  slug,
  locale,
  copied,
  copyLabel,
  copiedLabel,
  dossierLabel,
  onCopy,
}: {
  slug: string | null;
  locale: Locale;
  copied: boolean;
  copyLabel: string;
  copiedLabel: string;
  dossierLabel: string;
  onCopy: () => void;
}) {
  return (
    <div className="border-t border-[color:var(--color-border)] px-4 py-3 bg-[color:var(--color-surface)] space-y-2">
      {slug ? (
        <a
          href={`/${locale}/vessels/${slug}`}
          className="block w-full text-center px-3 py-2 rounded-md text-sm font-medium border border-[color:var(--color-accent)]/40 text-[color:var(--color-accent)] hover:bg-[color:var(--color-accent)]/10 transition-colors"
        >
          {dossierLabel}
        </a>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        onClick={onCopy}
        disabled={!slug}
        aria-live="polite"
        className="w-full"
      >
        {copied ? copiedLabel : copyLabel}
      </Button>
    </div>
  );
}

function SkeletonBody({ label }: { label: string }) {
  return (
    <div
      className="px-4 py-6 space-y-3"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="h-3 rounded bg-[color:var(--color-surface-2)] animate-pulse"
          style={{ width: `${60 + ((i * 13) % 35)}%` }}
        />
      ))}
    </div>
  );
}

function ErrorBody({
  title,
  body,
  retryLabel,
  onRetry,
}: {
  title: string;
  body: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div className="px-4 py-8 text-center">
      <h3 className="text-sm font-semibold text-[color:var(--color-danger)] mb-1">
        {title}
      </h3>
      <p className="text-xs text-[color:var(--color-text-muted)] mb-4">
        {body}
      </p>
      <Button variant="ghost" size="sm" onClick={onRetry}>
        {retryLabel}
      </Button>
    </div>
  );
}

export default VesselDrawer;
