export type Locale = "fr" | "en";

export const LOCALES: Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: string | undefined): value is Locale {
  return value === "fr" || value === "en";
}

export type Dict = {
  nav: {
    vessels: string;
    transhipments: string;
    donate: string;
  };
  home: {
    badge: string;
    title: string;
    subtitle: string;
    ctaPrimary: string;
    scopeHeading: string;
    scopeBody: string;
    disclaimerHeading: string;
    disclaimerBody: string;
    triageHeading: string;
    triageEmpty: string;
    activeAlertsHeading: string;
    recentTranshipmentsHeading: string;
    recentEventsHeading: string;
    seeAll: string;
    seeFleet: string;
    seeTranshipments: string;
    apiOfflineTitle: string;
    apiOfflineBody: string;
  };
  vessels: {
    title: string;
    lead: string;
    embedTitle: string;
    embedBody: string;
    embedCta: string;
    embedFullscreen: string;
    embedNotConnectedTitle: string;
    embedNotConnectedBody: string;
    fleetHeading: string;
  };
  vesselDetail: {
    back: string;
    flag: string;
    operator: string;
    imo: string;
    mmsi: string;
    windowLabel: string;
    window24h: string;
    window7d: string;
    window30d: string;
    window90d: string;
    mapTitle: string;
    mapEmpty: string;
    mapNotConnectedTitle: string;
    mapNotConnectedBody: string;
    eventLogHeading: string;
    eventLogEmpty: string;
    decimatedNote: string;
    rawPointCount: string;
    eventTypes: {
      enter_mpa: string;
      leave_mpa: string;
      enter_buffer: string;
      enter_subarea: string;
      ais_gap: string;
      severity_change: string;
      encounter: string;
      generic: string;
    };
  };
  transhipmentsPage: {
    title: string;
    lead: string;
    daysLabel: string;
    days7: string;
    days14: string;
    days30: string;
    tierLabel: string;
    tierAll: string;
    tierFlagged: string;
    tierCritical: string;
    summaryHeading: string;
    summaryScanned: string;
    summaryFlagged: string;
    summaryCritical: string;
    summaryBelow: string;
    summaryOperators: string;
    summaryIuu: string;
    section1Heading: string;
    section1Lead: string;
    section2Heading: string;
    section2Lead: string;
    section3Heading: string;
    section3Lead: string;
    sectionEmpty: string;
    signalsHeading: string;
    sourcesHeading: string;
    notesHeading: string;
    apiOfflineTitle: string;
    apiOfflineBody: string;
    disclaimer: string;
    calibrationLabel: string;
    durationLabel: string;
    subareaLabel: string;
  };
  footer: {
    tagline: string;
    quickLinks: string;
    sources: string;
    rights: string;
  };
};

const FR: Dict = {
  nav: {
    vessels: "Navires",
    transhipments: "Transhipments",
    donate: "Faire un don",
  },
  home: {
    badge: "Outil OSINT en soutien à la Captain Paul Watson Foundation",
    title: "Triage du jour — flotte krill CCAMLR.",
    subtitle:
      "Vue de tête : alertes actives sur la flotte, transhipments récemment scorés, derniers événements. Pistes d'enquête, pas preuve judiciaire. Conservation Measures CCAMLR 10-04 / 10-06 / 10-07 / 10-09.",
    ctaPrimary: "Voir la flotte complète",
    scopeHeading: "Périmètre",
    scopeBody:
      "14 navires CCAMLR-autorisés saison 2025/26 (Subareas 48.1–48.4). AIS public via AISStream.io ; encounters/gaps via Global Fishing Watch ; cross-check NCP-IUU 2025/26 + OFAC/UE/UK.",
    disclaimerHeading: "Cadre méthodologique",
    disclaimerBody:
      "Pistes d'enquête, pas éléments recevables au tribunal. Tout signal flaggé requiert vérification additionnelle.",
    triageHeading: "À traiter en priorité",
    triageEmpty: "Aucune alerte active dans cette fenêtre — flotte calme.",
    activeAlertsHeading: "Alertes actives sur la flotte",
    recentTranshipmentsHeading: "Transhipments scorés (7 derniers jours)",
    recentEventsHeading: "Derniers événements",
    seeAll: "Tout voir →",
    seeFleet: "Flotte →",
    seeTranshipments: "Page transhipments →",
    apiOfflineTitle: "API krill-watch non connectée",
    apiOfflineBody:
      "Démarre `npm run dev` (ou `python -m uvicorn server.app:app`) et configure `NEXT_PUBLIC_KRILL_WATCH_API` côté web pour activer le triage.",
  },
  vessels: {
    title: "La flotte krill suivie",
    lead:
      "Tracking AIS en direct via krill-watch — flotte CCAMLR-autorisée saison 2025/26.",
    embedTitle: "Carte live · krill-watch",
    embedBody:
      "Positions AIS temps réel, événements GFW, zones CCAMLR, alertes de gap. Données rafraîchies par le dashboard OSINT.",
    embedCta: "Ouvrir krill-watch →",
    embedFullscreen: "Plein écran ↗",
    embedNotConnectedTitle: "Map non connectée",
    embedNotConnectedBody:
      "Pour afficher la carte live, lance krill-watch (`docker run` ou `python main.py`) et configure `NEXT_PUBLIC_KRILL_WATCH_API` côté web.",
    fleetHeading: "Navires suivis",
  },
  vesselDetail: {
    back: "← Retour à la flotte",
    flag: "Pavillon",
    operator: "Opérateur",
    imo: "IMO",
    mmsi: "MMSI",
    windowLabel: "Fenêtre temporelle",
    window24h: "24 h",
    window7d: "7 j",
    window30d: "30 j",
    window90d: "90 j",
    mapTitle: "Trace AIS",
    mapEmpty: "Aucune position AIS dans cette fenêtre.",
    mapNotConnectedTitle: "krill-watch non connecté",
    mapNotConnectedBody:
      "Pour afficher la trace AIS, démarre krill-watch et définis `NEXT_PUBLIC_KRILL_WATCH_API`.",
    eventLogHeading: "Événements dans la fenêtre",
    eventLogEmpty: "Aucun événement enregistré pour ce navire dans cette fenêtre.",
    decimatedNote: "Trace décimée pour le rendu.",
    rawPointCount: "points bruts",
    eventTypes: {
      enter_mpa: "Entrée en MPA",
      leave_mpa: "Sortie de MPA",
      enter_buffer: "Entrée zone tampon",
      enter_subarea: "Transition de subarea CCAMLR",
      ais_gap: "Gap AIS",
      severity_change: "Changement de sévérité",
      encounter: "Encounter",
      generic: "Événement",
    },
  },
  transhipmentsPage: {
    title: "Revue des transhipments",
    lead:
      "Encounters scorés sur la flotte krill et la Convention Area CCAMLR. Pistes d'enquête, pas preuve judiciaire.",
    daysLabel: "Fenêtre",
    days7: "7 j",
    days14: "14 j",
    days30: "30 j",
    tierLabel: "Filtre",
    tierAll: "Tous",
    tierFlagged: "Flagged",
    tierCritical: "Critical",
    summaryHeading: "Vue d'ensemble",
    summaryScanned: "encounters scannés",
    summaryFlagged: "flagged (≥ 0.50)",
    summaryCritical: "CRITICAL (≥ 0.75)",
    summaryBelow: "sous le seuil",
    summaryOperators: "Opérateurs touchés",
    summaryIuu: "Navires IUU/sanctions vus",
    section1Heading: "§1 — Opérateurs krill (priorité)",
    section1Lead:
      "Encounters touchant un opérateur krill listé. Section frontale du rapport.",
    section2Heading: "§2 — Convention Area CCAMLR (contexte)",
    section2Lead:
      "Autres encounters dans la Convention Area, toutes pêches confondues. Capture le signal IUU plus large autour de la pêcherie krill.",
    section3Heading: "§3 — Sous le seuil (transparence)",
    section3Lead:
      "Encounters analysés et scorés sous 0.50. Listés ici pour montrer que le scorer les a considérés et rejetés.",
    sectionEmpty: "Aucun encounter dans cette section sur la fenêtre choisie.",
    signalsHeading: "Signaux contributifs",
    sourcesHeading: "Sources publiques",
    notesHeading: "Notes méthodologiques",
    apiOfflineTitle: "API krill-watch non connectée",
    apiOfflineBody:
      "Démarre `npm run dev` ou `python -m uvicorn server.app:app` pour activer la revue.",
    disclaimer:
      "⚠ Pistes d'enquête, pas preuve judiciaire. Tout flag requiert vérification additionnelle. Suit les Conservation Measures CCAMLR 10-04 / 10-06 / 10-07 / 10-09.",
    calibrationLabel: "Calibration",
    durationLabel: "durée",
    subareaLabel: "subarea",
  },
  footer: {
    tagline: "Observation OSINT en soutien à la Captain Paul Watson Foundation.",
    quickLinks: "Liens rapides",
    sources: "Sources & partenaires",
    rights: "Open-source — GPL-3.",
  },
};

const EN: Dict = {
  nav: {
    vessels: "Vessels",
    transhipments: "Transhipments",
    donate: "Donate",
  },
  home: {
    badge: "OSINT tool in support of the Captain Paul Watson Foundation",
    title: "Today's triage — CCAMLR krill fleet.",
    subtitle:
      "What to look at first: active alerts on the fleet, recently scored transhipments, latest events. Investigative leads, not judicial evidence. CCAMLR Conservation Measures 10-04 / 10-06 / 10-07 / 10-09.",
    ctaPrimary: "See the full fleet",
    scopeHeading: "Scope",
    scopeBody:
      "14 vessels CCAMLR-authorised for the 2025/26 krill fishery (Subareas 48.1–48.4). Public AIS via AISStream.io; encounters/gaps via Global Fishing Watch; cross-check NCP-IUU 2025/26 + OFAC/EU/UK sanctions.",
    disclaimerHeading: "Methodological framing",
    disclaimerBody:
      "Investigative leads, not judicial evidence. Any flagged signal requires further verification before public action.",
    triageHeading: "Top priority",
    triageEmpty: "No active alerts in this window — fleet quiet.",
    activeAlertsHeading: "Active alerts on the fleet",
    recentTranshipmentsHeading: "Scored transhipments (last 7 days)",
    recentEventsHeading: "Latest events",
    seeAll: "See all →",
    seeFleet: "Fleet →",
    seeTranshipments: "Transhipment review →",
    apiOfflineTitle: "krill-watch API not connected",
    apiOfflineBody:
      "Run `npm run dev` (or `python -m uvicorn server.app:app`) and set `NEXT_PUBLIC_KRILL_WATCH_API` on the web side to enable triage.",
  },
  vessels: {
    title: "The tracked krill fleet",
    lead:
      "Live AIS tracking via krill-watch — CCAMLR-authorised fleet for the 2025/26 season.",
    embedTitle: "Live map · krill-watch",
    embedBody:
      "Real-time AIS positions, Global Fishing Watch events, CCAMLR zones, AIS-gap alerts. Data refreshed by the OSINT dashboard.",
    embedCta: "Open krill-watch →",
    embedFullscreen: "Fullscreen ↗",
    embedNotConnectedTitle: "Map not connected",
    embedNotConnectedBody:
      "To display the live map, run krill-watch (`docker run` or `python main.py`) and set `NEXT_PUBLIC_KRILL_WATCH_API` on the web side.",
    fleetHeading: "Tracked vessels",
  },
  vesselDetail: {
    back: "← Back to the fleet",
    flag: "Flag",
    operator: "Operator",
    imo: "IMO",
    mmsi: "MMSI",
    windowLabel: "Time window",
    window24h: "24h",
    window7d: "7d",
    window30d: "30d",
    window90d: "90d",
    mapTitle: "AIS track",
    mapEmpty: "No AIS positions in this window.",
    mapNotConnectedTitle: "krill-watch not connected",
    mapNotConnectedBody:
      "To display the AIS track, run krill-watch and set `NEXT_PUBLIC_KRILL_WATCH_API`.",
    eventLogHeading: "Events in this window",
    eventLogEmpty: "No events logged for this vessel in this window.",
    decimatedNote: "Track decimated for display.",
    rawPointCount: "raw points",
    eventTypes: {
      enter_mpa: "Entered MPA",
      leave_mpa: "Left MPA",
      enter_buffer: "Entered buffer zone",
      enter_subarea: "CCAMLR subarea transition",
      ais_gap: "AIS gap",
      severity_change: "Severity change",
      encounter: "Encounter",
      generic: "Event",
    },
  },
  transhipmentsPage: {
    title: "Transhipment review",
    lead:
      "Scored encounters across the krill fleet and the CCAMLR Convention Area. Investigative leads, not judicial evidence.",
    daysLabel: "Window",
    days7: "7d",
    days14: "14d",
    days30: "30d",
    tierLabel: "Filter",
    tierAll: "All",
    tierFlagged: "Flagged",
    tierCritical: "Critical",
    summaryHeading: "Executive summary",
    summaryScanned: "encounters scanned",
    summaryFlagged: "flagged (≥ 0.50)",
    summaryCritical: "CRITICAL (≥ 0.75)",
    summaryBelow: "below threshold",
    summaryOperators: "Krill operators touched",
    summaryIuu: "IUU / sanctioned vessels seen",
    section1Heading: "§1 — Krill operators (priority)",
    section1Lead:
      "Encounters touching a listed krill operator. Front section of the report.",
    section2Heading: "§2 — CCAMLR Convention Area (background)",
    section2Lead:
      "Other encounters inside the Convention Area, all fisheries pooled. Captures the broader IUU signal around the krill fishery.",
    section3Heading: "§3 — Below threshold (transparency)",
    section3Lead:
      "Encounters analysed and scored under 0.50. Listed to show the scorer did consider them and rejected them.",
    sectionEmpty: "No encounters in this section in the chosen window.",
    signalsHeading: "Contributing signals",
    sourcesHeading: "Public sources",
    notesHeading: "Methodological notes",
    apiOfflineTitle: "krill-watch API not connected",
    apiOfflineBody:
      "Run `npm run dev` or `python -m uvicorn server.app:app` to enable the review.",
    disclaimer:
      "⚠ Investigative leads, not judicial evidence. Any flag requires further verification. Follows CCAMLR Conservation Measures 10-04 / 10-06 / 10-07 / 10-09.",
    calibrationLabel: "Calibration",
    durationLabel: "duration",
    subareaLabel: "subarea",
  },
  footer: {
    tagline: "OSINT observation in support of the Captain Paul Watson Foundation.",
    quickLinks: "Quick links",
    sources: "Sources & partners",
    rights: "Open-source — GPL-3.",
  },
};

export const DICTIONARIES: Record<Locale, Dict> = { fr: FR, en: EN };

export function getDict(locale: Locale): Dict {
  return DICTIONARIES[locale];
}

export function localized<T>(value: { en: T; fr: T }, locale: Locale): T {
  return value[locale];
}
