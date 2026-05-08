import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import {
  apiBaseUrl,
  fetchVesselSummaries,
  type VesselSummary,
} from "@/lib/krill-watch";
import {
  DEFAULT_LIVE_STATE,
  readLiveState,
  type LiveState,
} from "@/lib/live-url-state";
import type { LiveFleetVessel } from "@/components/map/LiveTrackerMap";
import { LivePageClient } from "./LivePageClient";

export const dynamic = "force-dynamic";

const META: Record<Locale, { title: string; description: string }> = {
  fr: {
    title: "Live tracker",
    description:
      "Carte live des navires industriels suivis par krill-watch — krill antarctique, sanctuaires IWC, Galápagos et Afrique de l'Ouest. Positions AIS, ports d'attache et zones protégées.",
  },
  en: {
    title: "Live tracker",
    description:
      "Live map of the industrial vessels tracked by krill-watch — Antarctic krill, IWC sanctuaries, Galápagos and West Africa. AIS positions, home ports and protected zones.",
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = META[locale];
  return {
    title: `${t.title} · krill-watch`,
    description: t.description,
    alternates: {
      canonical: `/${locale}/live`,
      languages: { fr: "/fr/live", en: "/en/live" },
    },
    openGraph: {
      title: `${t.title} · krill-watch`,
      description: t.description,
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${t.title} · krill-watch`,
      description: t.description,
      images: ["/api/og/default"],
    },
  };
}

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function searchParamsToURLSearchParams(
  raw: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    if (v == null) continue;
    if (Array.isArray(v)) {
      v.forEach((item) => out.append(k, item));
    } else {
      out.set(k, v);
    }
  }
  return out;
}

function toLiveFleet(v: VesselSummary): LiveFleetVessel {
  return {
    mmsi: v.mmsi ?? v.slug,
    slug: v.slug,
    name: v.name,
    flag: v.flag,
    severity: v.severity,
    friendly: v.friendly,
    current_zones: v.current_zones,
    last_position: v.last_position
      ? {
          lat: v.last_position.lat,
          lon: v.last_position.lon,
          ts: v.last_position.ts,
          sog: null,
          cog: null,
          port_name: v.last_position.port_name ?? null,
          port_country: v.last_position.port_country ?? null,
          port_note: v.last_position.port_note ?? null,
        }
      : null,
    last_seen: v.last_seen,
    position_source: v.position_source ?? null,
  };
}

export default async function LivePage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typedLocale: Locale = locale;
  const raw = await searchParams;
  const sp = searchParamsToURLSearchParams(raw);

  const initialState: LiveState = {
    ...readLiveState(sp),
  };
  const apiBase = apiBaseUrl() ?? "";

  const initialVessels = await fetchVesselSummaries();
  // Keep vessels with a live AIS position OR a fallback home_port — the
  // map distinguishes them by ``position_source`` and home-port markers
  // are rendered as a grey hollow ring (no live ping).
  const initialFleet: LiveFleetVessel[] = initialVessels
    .filter((v) => v.last_position && v.last_position.lat != null)
    .map(toLiveFleet);

  // Strict mode: if the initial state asks for a vessel that doesn't exist
  // in the snapshot, drop it so the drawer doesn't open into a 404 fetch.
  if (initialState.selectedSlug) {
    const found = initialFleet.some(
      (v) => v.slug === initialState.selectedSlug,
    );
    if (!found && initialVessels.every((v) => v.slug !== initialState.selectedSlug)) {
      initialState.selectedSlug = null;
    }
  }

  const safeState: LiveState = {
    selectedSlug: initialState.selectedSlug,
    filter: initialState.filter,
    layers: initialState.layers,
    nasaOpacity: initialState.nasaOpacity,
  };
  // Surface defaults to satisfy strict no-null types on layers/filter when
  // somebody fed garbage params to URL.
  if (!safeState.filter || !safeState.filter.bucket) {
    safeState.filter = DEFAULT_LIVE_STATE.filter;
  }

  return (
    <LivePageClient
      locale={typedLocale}
      apiBase={apiBase}
      initialFleet={initialFleet}
      initialVessels={initialVessels}
      initialState={safeState}
    />
  );
}
