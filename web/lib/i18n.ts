export type Locale = "fr" | "en";

export const LOCALES: Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: string | undefined): value is Locale {
  return value === "fr" || value === "en";
}

export type Dict = {
  nav: {
    vessels: string;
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
    donate: "Faire un don",
  },
  home: {
    badge: "Outil OSINT en soutien à la Captain Paul Watson Foundation",
    title: "krill-watch — observation OSINT de la flotte krill CCAMLR.",
    subtitle:
      "Outil indépendant d'observation des navires autorisés à pêcher le krill antarctique. Croisement public AIS, GFW, listes CCAMLR-IUU et sanctions. Pistes d'enquête, pas preuve judiciaire.",
    ctaPrimary: "Voir la flotte",
    scopeHeading: "Périmètre",
    scopeBody:
      "14 navires CCAMLR-autorisés saison 2025/26 (Subareas 48.1–48.4). Données AIS publiques agrégées par AISStream.io ; événements de pêche, encounters et gaps fournis par Global Fishing Watch ; zones polygonales CCAMLR. Cross-check sanctions OFAC / UE / UK et liste NCP-IUU 2025/26.",
    disclaimerHeading: "Cadre méthodologique",
    disclaimerBody:
      "Cet outil produit des pistes d'enquête, pas des éléments recevables au tribunal. Tout signal flaggé requiert vérification additionnelle avant action publique. Le scoring suit les Conservation Measures CCAMLR 10-04 / 10-06 / 10-07 / 10-09.",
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
    donate: "Donate",
  },
  home: {
    badge: "OSINT tool in support of the Captain Paul Watson Foundation",
    title: "krill-watch — OSINT observation of the CCAMLR krill fleet.",
    subtitle:
      "Independent observation tool for the licensed Antarctic krill fishing fleet. Cross-references public AIS, GFW, CCAMLR-IUU listings and sanctions. Investigative leads, not judicial evidence.",
    ctaPrimary: "See the fleet",
    scopeHeading: "Scope",
    scopeBody:
      "14 vessels licensed by CCAMLR for the 2025/26 krill fishery (Subareas 48.1–48.4). Public AIS data aggregated by AISStream.io; fishing events, encounters and gaps provided by Global Fishing Watch; CCAMLR polygon zones. OFAC / EU / UK sanctions and 2025/26 NCP-IUU list cross-checks.",
    disclaimerHeading: "Methodological framing",
    disclaimerBody:
      "This tool produces investigative leads, not judicial evidence. Any flagged signal requires further verification before public action. Scoring follows CCAMLR Conservation Measures 10-04 / 10-06 / 10-07 / 10-09.",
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
