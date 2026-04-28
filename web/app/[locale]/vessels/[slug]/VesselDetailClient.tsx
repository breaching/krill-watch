"use client";

import * as React from "react";
import { VesselHistoryMap } from "./VesselHistoryMap";
import type { Locale } from "@/lib/i18n";

// Thin client boundary for the interactive history block. The rest of the
// vessel detail page (header, identity, event log, incidents) stays
// server-rendered for SEO and TTFB. We isolate just the bits that need
// MapLibre + state in this client island so the surrounding tree never
// pays the JS cost.
type Props = {
  slug: string;
  apiBase: string;
  locale: Locale;
};

export function VesselDetailClient({ slug, apiBase, locale }: Props) {
  return <VesselHistoryMap slug={slug} apiBase={apiBase} locale={locale} />;
}

export default VesselDetailClient;
