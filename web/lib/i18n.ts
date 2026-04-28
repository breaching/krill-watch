export type Locale = "fr" | "en";

export const LOCALES: Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "fr";

export function isLocale(value: string | undefined): value is Locale {
  return value === "fr" || value === "en";
}

export type Dict = {
  nav: {
    vessels: string;
  };
  home: {
    badge: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    aboutHeading: string;
    aboutBody: string;
  };
  vessels: {
    title: string;
    lead: string;
    embedTitle: string;
    embedBody: string;
    embedCta: string;
    fleetHeading: string;
    missionKrill: string;
    missionWhaling: string;
    missionIuuFishing: string;
  };
  vesselDetail: {
    backLink: string;
    liveData: string;
    noEvents: string;
    eventLogHeading: string;
    windowLabel: string;
    eventFilter: {
      all: string;
      zoneEntered: string;
      zoneLeft: string;
      aisGap: string;
      aisSeen: string;
      severityChanged: string;
    };
  };
  footer: {
    tagline: string;
    sources: string;
    rights: string;
  };
  common: {
    source: string;
    sources: string;
    learnMore: string;
  };
};

const FR: Dict = {
  nav: {
    vessels: "Navires",
  },
  home: {
    badge: "Maritime OSINT — flotte de pêche au krill antarctique",
    title: "Surveillance en temps réel",
    titleAccent: "de la flotte krill licenciée CCAMLR.",
    subtitle:
      "Tableau de bord OSINT qui agrège AIS public, profils GFW et registres pour produire une carte interactive et des rapports de preuves structurés sur chaque navire krill opérant dans l'océan Austral. Les coupures AIS dans les eaux protégées sont signalées automatiquement.",
    ctaPrimary: "Ouvrir le tracker",
    ctaSecondary: "Voir le code",
    aboutHeading: "À propos du projet",
    aboutBody:
      "krill-watch est conçu pour les analystes : ONG de conservation, secrétariat CCAMLR, journalistes d'investigation. La même logique tourne en serveur cloud léger ou hors-ligne sur Raspberry Pi + RTL-SDR pour la capture RF AIS directe depuis un navire de campagne en mer. Code source GPL-3, données et calibration auditables.",
  },
  vessels: {
    title: "Navires suivis",
    lead: "Chaque navire industriel suivi par krill-watch dans le cadre des campagnes CPWF. Le statut, les zones et les positions live sont fournis par le service OSINT companion.",
    embedTitle: "Tracker live",
    embedBody:
      "La carte interactive ci-dessus est alimentée par krill-watch. Cliquez sur un navire pour son suivi détaillé, son journal d'événements et ses signalements de zone.",
    embedCta: "Ouvrir le tracker complet →",
    fleetHeading: "Navires suivis",
    missionKrill: "Pêche au krill (CCAMLR)",
    missionWhaling: "Chasse à la baleine (sanctuaires CBI)",
    missionIuuFishing: "Pêche INN",
  },
  vesselDetail: {
    backLink: "← Retour à la flotte",
    liveData: "Données live krill-watch",
    noEvents: "Aucun événement enregistré dans la fenêtre courante.",
    eventLogHeading: "Journal d'événements",
    windowLabel: "Fenêtre",
    eventFilter: {
      all: "Tous",
      zoneEntered: "Entrée zone",
      zoneLeft: "Sortie zone",
      aisGap: "Coupure AIS",
      aisSeen: "AIS revu",
      severityChanged: "Changement sévérité",
    },
  },
  footer: {
    tagline:
      "Outil OSINT open-source pour le suivi de la flotte krill antarctique sous CCAMLR.",
    sources: "Sources",
    rights: "Tous droits réservés.",
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "En savoir plus",
  },
};

const EN: Dict = {
  nav: {
    vessels: "Vessels",
  },
  home: {
    badge: "Maritime OSINT — Antarctic krill fishing fleet",
    title: "Live tracking of the",
    titleAccent: "CCAMLR-licensed krill fleet.",
    subtitle:
      "OSINT dashboard aggregating public AIS, GFW profiles and registry data to produce an interactive map and structured evidence reports on every krill vessel operating in the Southern Ocean. AIS gaps inside protected waters are flagged automatically.",
    ctaPrimary: "Open the tracker",
    ctaSecondary: "View the code",
    aboutHeading: "About this project",
    aboutBody:
      "krill-watch is built for analysts: conservation NGOs, the CCAMLR secretariat, investigative journalists. The same logic runs on a lightweight cloud VM or offline on a Raspberry Pi + RTL-SDR for direct RF AIS capture from a campaign vessel at sea. GPL-3 source, auditable data and calibration.",
  },
  vessels: {
    title: "Tracked vessels",
    lead: "Every industrial vessel currently tracked by krill-watch across CPWF campaigns. Status, zones and live positions are provided by the companion OSINT service.",
    embedTitle: "Live tracker",
    embedBody:
      "The interactive map above is powered by krill-watch. Click any vessel for its detailed track, event log and zone alerts.",
    embedCta: "Open the full tracker →",
    fleetHeading: "Tracked vessels",
    missionKrill: "Krill fishing (CCAMLR)",
    missionWhaling: "Commercial whaling (IWC sanctuaries)",
    missionIuuFishing: "IUU fishing",
  },
  vesselDetail: {
    backLink: "← Back to fleet",
    liveData: "Live data from krill-watch",
    noEvents: "No events recorded in the current window.",
    eventLogHeading: "Event log",
    windowLabel: "Window",
    eventFilter: {
      all: "All",
      zoneEntered: "Zone entered",
      zoneLeft: "Zone left",
      aisGap: "AIS gap",
      aisSeen: "AIS seen",
      severityChanged: "Severity changed",
    },
  },
  footer: {
    tagline:
      "Open-source OSINT tool for monitoring the CCAMLR Antarctic krill fishing fleet.",
    sources: "Sources",
    rights: "All rights reserved.",
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "Learn more",
  },
};

const DICT: Record<Locale, Dict> = { fr: FR, en: EN };

export function getDict(locale: Locale): Dict {
  return DICT[locale];
}

export function localized<T>(
  value: { en: T; fr: T },
  locale: Locale,
): T {
  return value[locale];
}
