export type Locale = "fr" | "en";

export const LOCALES: Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "fr";

export function isLocale(value: string | undefined): value is Locale {
  return value === "fr" || value === "en";
}

type MissionTile = { title: string; blurb: string };
type MethodStep = { title: string; body: string };
type StakeCard = { title: string; body: string };

export type Dict = {
  nav: {
    vessels: string;
  };
  home: {
    badge: string;
    title: string;
    titleAccent: string;
    heroLead: string;
    heroSub: string;
    ctaPrimary: string;
    ctaHowItWorks: string;
    alertsHeading: string;
    alertsLead: string;
    alertsEmpty: string;
    alertsSeenAgo: string;
    alertsViewAll: string;
    missionsHeading: string;
    missionsLead: string;
    missionsCount: string;
    missionsLink: string;
    missions: {
      krill: MissionTile;
      whaling: MissionTile;
      iuuGalapagos: MissionTile;
      iuuWestAfrica: MissionTile;
    };
    methodHeading: string;
    methodLead: string;
    methodCollect: MethodStep;
    methodDetect: MethodStep;
    methodPublish: MethodStep;
    disclaimerHeading: string;
    disclaimer: string;
    aboutLink: string;
    secondaryHeading: string;
    secondaryPlaybook: string;
    secondaryCalibration: string;
    secondarySource: string;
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
    missionGalapagos: string;
    missionWestAfrica: string;
    missionIuuFishing: string;
  };
  vesselDetail: {
    backLink: string;
    liveData: string;
    noEvents: string;
    eventLogHeading: string;
    incidentsHeading: string;
    incidentsEmpty: string;
    incidentConfidenceHigh: string;
    incidentConfidenceMedium: string;
    incidentConfidenceLow: string;
    incidentSourcesLabel: string;
    windowLabel: string;
    flagLabel: string;
    eventFilter: {
      all: string;
      zoneEntered: string;
      zoneLeft: string;
      aisGap: string;
      aisSeen: string;
      severityChanged: string;
    };
  };
  about: {
    pageTitle: string;
    pageLead: string;
    whyHeading: string;
    whyBody: string;
    stakesHeading: string;
    stakesLead: string;
    stakeKrill: StakeCard;
    stakeWhaling: StakeCard;
    stakeIuuGalapagos: StakeCard;
    stakeIuuWestAfrica: StakeCard;
    whatHeading: string;
    whatLead: string;
    sourcesHeading: string;
    sourcesLead: string;
    limitsHeading: string;
    limitsBody: string;
    glossaryHeading: string;
    glossaryLead: string;
    backHome: string;
  };
  footer: {
    tagline: string;
    disclaimer: string;
    sources: string;
    project: string;
    about: string;
    rights: string;
    health: {
      online: string;
      offline: string;
      gfwAge: string;
      aisLive: string;
      aisOff: string;
      version: string;
    };
  };
  common: {
    source: string;
    sources: string;
    learnMore: string;
  };
  severity: {
    critical: string;
    suspicious: string;
    watch: string;
    normal: string;
    criticalDesc: string;
    suspiciousDesc: string;
    watchDesc: string;
    normalDesc: string;
  };
  states: {
    loading: string;
    offline: string;
    empty: string;
  };
};

const FR: Dict = {
  nav: {
    vessels: "Navires",
  },
  home: {
    badge: "OSINT maritime - projet indépendant, quatre campagnes suivies en continu",
    title: "Collecte de preuves",
    titleAccent: "sur les flottes industrielles qui opèrent en zones protégées.",
    heroLead:
      "Outil OSINT open-source construit par un sympathisant des campagnes Captain Paul Watson Foundation et Sea Shepherd. Le pipeline suit en continu les navires industriels qui entrent dans des aires marines protégées et des sanctuaires. Chaque alerte est horodatée, sourcée et reproductible.",
    heroSub:
      "Tableau de bord OSINT - AIS public, Global Fishing Watch, registres officiels. Les coupures AIS en eaux protégées sont signalées automatiquement.",
    ctaPrimary: "Ouvrir le tracker",
    ctaHowItWorks: "Comment ça marche",
    alertsHeading: "Signalements actifs",
    alertsLead:
      "Les navires actuellement classés CRITIQUE ou SUSPECT par le pipeline. Cliquez pour le détail.",
    alertsEmpty:
      "Aucun signalement actif. Le dashboard reste en surveillance.",
    alertsSeenAgo: "Dernière position",
    alertsViewAll: "Voir toute la flotte →",
    missionsHeading: "Quatre campagnes suivies",
    missionsLead:
      "Le même pipeline OSINT couvre quatre fronts où des flottes industrielles opèrent en lisière, ou à l'intérieur, d'aires protégées - krill antarctique, chasse à la baleine, Galápagos, Afrique de l'Ouest.",
    missionsCount: "{count} navires",
    missionsLink: "Voir la flotte →",
    missions: {
      krill: {
        title: "Krill antarctique",
        blurb:
          "Aire de Convention CCAMLR - pêche industrielle au cœur de la chaîne alimentaire antarctique. Aker BioMarine et la flotte chinoise concentrent l'effort autour de la péninsule.",
      },
      whaling: {
        title: "Chasse à la baleine",
        blurb:
          "Japon (Kangei Maru) et Islande (Hvalur 8 et 9) poursuivent la chasse commerciale en dehors du moratoire CBI de 1986.",
      },
      iuuGalapagos: {
        title: "Galápagos · INN",
        blurb:
          "Flotte chinoise de calamariers massée chaque année à la limite de la Réserve marine des Galápagos. Pic d'effort entre août et novembre.",
      },
      iuuWestAfrica: {
        title: "Afrique de l'Ouest · INN",
        blurb:
          "Super-chalutiers chinois et russes dans les ZEE du Sénégal, de la Mauritanie et de la Guinée. Effondrement documenté des pêches artisanales locales.",
      },
    },
    methodHeading: "Méthode et limites",
    methodLead:
      "Trois étapes, toutes traçables. Aucune opinion : seulement des données publiques recoupées.",
    methodCollect: {
      title: "Collecter",
      body: "AIS public via AISStream, profils Global Fishing Watch, registres officiels (CCAMLR, OFAC, ITF). Cache local DuckDB, aucune donnée propriétaire.",
    },
    methodDetect: {
      title: "Détecter",
      body: "Intersection géographique avec les zones protégées, classification des coupures AIS, score de transbordement (six signaux pondérés, plafonné à 0,90), tier de sévérité.",
    },
    methodPublish: {
      title: "Publier",
      body: "Dashboard live, rapports HTML hebdomadaires reproductibles, alertes Discord et Slack par mission. Calibration auditable, code GPL-3.",
    },
    disclaimerHeading: "Investigation, pas verdict",
    disclaimer:
      "Outil d'investigation, pas une preuve juridique. Tout signalement demande une vérification indépendante (photographies, manifestes, témoignages) avant publication ou action publique.",
    aboutLink: "Le projet en détail →",
    secondaryHeading: "Pour aller plus loin",
    secondaryPlaybook: "Manuel d'enquête",
    secondaryCalibration: "Calibration du score",
    secondarySource: "Code source",
  },
  vessels: {
    title: "Navires suivis",
    lead: "Chaque navire industriel suivi par krill-watch sur les quatre campagnes du projet. Le statut, les zones et les positions live sont fournis par le service OSINT companion.",
    embedTitle: "Tracker live",
    embedBody:
      "La carte interactive ci-dessus est alimentée par krill-watch. Cliquez sur un navire pour son suivi détaillé, son journal d'événements et ses signalements de zone.",
    embedCta: "Ouvrir le tracker complet →",
    fleetHeading: "Navires suivis",
    missionKrill: "Pêche au krill (CCAMLR)",
    missionWhaling: "Chasse à la baleine (sanctuaires CBI)",
    missionGalapagos: "Galápagos - flotte chinoise (calamars)",
    missionWestAfrica: "Afrique de l'Ouest - super-chalutiers",
    missionIuuFishing: "Pêche INN",
  },
  vesselDetail: {
    backLink: "← Retour à la flotte",
    liveData: "Données live krill-watch",
    noEvents: "Aucun événement enregistré dans la fenêtre courante.",
    eventLogHeading: "Journal d'événements",
    incidentsHeading: "Incidents documentés",
    incidentsEmpty: "Aucun incident curaté lié à ce navire pour le moment.",
    incidentConfidenceHigh: "Confiance haute",
    incidentConfidenceMedium: "Confiance moyenne",
    incidentConfidenceLow: "Confiance faible",
    incidentSourcesLabel: "Sources",
    windowLabel: "Fenêtre",
    flagLabel: "Pavillon",
    eventFilter: {
      all: "Tous",
      zoneEntered: "Entrée zone",
      zoneLeft: "Sortie zone",
      aisGap: "Coupure AIS",
      aisSeen: "AIS revu",
      severityChanged: "Changement sévérité",
    },
  },
  about: {
    pageTitle: "Le projet en détail",
    pageLead:
      "Pourquoi krill-watch existe, ce qui se joue derrière les campagnes que nous suivons, comment l'outil collecte ses preuves, et où sont ses limites.",
    whyHeading: "Pourquoi cet outil",
    whyBody:
      "krill-watch est un projet personnel et indépendant, construit par un sympathisant des campagnes de la Captain Paul Watson Foundation et de Sea Shepherd, sensible à la cause de la pêche illégale. L'outil rend visibles les flottes industrielles opérant dans des aires marines protégées, des sanctuaires baleiniers ou les zones économiques exclusives d'États qui n'ont pas les moyens de les surveiller. Il s'inspire du travail de terrain de CPWF et de Sea Shepherd et a vocation à le soutenir - sans aucune affiliation officielle avec l'une ou l'autre de ces organisations. Son rôle n'est pas de juger, c'est de documenter, et de mettre les éléments à disposition des enquêteurs, journalistes et régulateurs qui pourront agir.",
    stakesHeading: "Ce qui est en jeu",
    stakesLead:
      "Quatre campagnes, quatre écosystèmes, quatre cadres réglementaires. Un même outil de collecte.",
    stakeKrill: {
      title: "Krill antarctique",
      body: "Le krill est l'espèce-clé de l'océan Austral : nourriture des baleines, des manchots, des phoques et des poissons. La pêche industrielle s'y est intensifiée depuis 2010, principalement portée par Aker BioMarine (Norvège) et une flotte chinoise en expansion. Elle se concentre autour de la péninsule Antarctique, juste à l'extérieur des aires marines protégées proposées - qui restent bloquées au sein de la CCAMLR.",
    },
    stakeWhaling: {
      title: "Chasse à la baleine",
      body: "Le moratoire de la Commission baleinière internationale est en vigueur depuis 1986. Trois nations s'y opposent ouvertement : le Japon (sorti de la CBI en 2019), l'Islande et la Norvège. Le Kangei Maru, baleinier-usine japonais lancé en 2024, et les catchers islandais Hvalur 8 et 9 sont les navires les plus suivis. L'entrée dans un sanctuaire CBI est le signal principal.",
    },
    stakeIuuGalapagos: {
      title: "Galápagos",
      body: "Chaque année entre août et novembre, plusieurs centaines de calamariers chinois se massent à la limite de la Réserve marine des Galápagos. Cette flotte échappe pour partie à toute juridiction et plusieurs incursions documentées dans la zone protégée ont eu lieu. Les reefers Pingtan-affiliés en sont les nœuds logistiques.",
    },
    stakeIuuWestAfrica: {
      title: "Afrique de l'Ouest",
      body: "Les ZEE du Sénégal, de la Mauritanie et de la Guinée subissent depuis vingt ans la pression de super-chalutiers chinois et russes. EJF et Greenpeace ont documenté l'effondrement des pêches artisanales locales et l'insécurité alimentaire qui en découle. La transparence AIS y est plus faible qu'ailleurs.",
    },
    whatHeading: "Ce que fait krill-watch",
    whatLead:
      "Trois étapes, toutes traçables : collecte de sources publiques, détection automatique d'anomalies, publication d'évidences reproductibles.",
    sourcesHeading: "Sources et méthodologie",
    sourcesLead:
      "Aucune donnée privée. Tout est publiquement vérifiable et tout est cité.",
    limitsHeading: "Limites",
    limitsBody:
      "L'AIS peut être éteint volontairement ou souffrir d'angles morts satellitaires : une absence de signal n'est pas une preuve d'inactivité. Les MMSI peuvent être usurpés. Les scores et alertes sont des leads d'enquête, pas des verdicts. Aucun élément produit ici n'est utilisable seul devant un tribunal - il faut des artefacts indépendants (photographies, manifestes, témoignages, imagerie satellite avec chaîne de garde).",
    glossaryHeading: "Glossaire",
    glossaryLead:
      "Les acronymes survolables dans le reste du site renvoient à cette section.",
    backHome: "← Retour à l'accueil",
  },
  footer: {
    tagline:
      "Outil OSINT open-source, indépendant, pour le suivi des flottes industrielles dans les zones marines protégées.",
    disclaimer:
      "Projet personnel et indépendant, construit par un sympathisant. Aucune affiliation avec la Captain Paul Watson Foundation ni avec Sea Shepherd - krill-watch s'inspire de leur travail et soutient leurs campagnes, sans en faire officiellement partie.",
    sources: "Sources",
    project: "Le projet",
    about: "À propos",
    rights: "Tous droits réservés.",
    health: {
      online: "API en ligne",
      offline: "API hors ligne",
      gfwAge: "Snapshot GFW",
      aisLive: "AIS live",
      aisOff: "AIS désactivé",
      version: "version",
    },
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "En savoir plus",
  },
  severity: {
    critical: "Critique",
    suspicious: "Suspect",
    watch: "À surveiller",
    normal: "Normal",
    criticalDesc:
      "Présence dans une zone protégée ou correspondance avec une liste de sanctions. Vérification immédiate requise.",
    suspiciousDesc:
      "Coupure AIS, comportement anormal ou opérateur déjà signalé. Suivi rapproché.",
    watchDesc:
      "Activité notable mais sans indicateur fort. Le navire reste sous observation.",
    normalDesc: "Activité conforme aux registres et aux zones autorisées.",
  },
  states: {
    loading: "Chargement des données live…",
    offline:
      "Service OSINT injoignable. Les pages affichent les données en cache jusqu'à reconnexion.",
    empty: "Aucun signalement actif. Le dashboard reste en surveillance.",
  },
};

const EN: Dict = {
  nav: {
    vessels: "Vessels",
  },
  home: {
    badge: "Maritime OSINT - independent project, four campaigns under continuous watch",
    title: "Evidence collection",
    titleAccent: "on industrial fleets operating inside protected waters.",
    heroLead:
      "Open-source OSINT tool built by a supporter of the Captain Paul Watson Foundation and Sea Shepherd campaigns. The pipeline continuously tracks industrial vessels entering marine protected areas and sanctuaries. Every alert is timestamped, sourced, and reproducible.",
    heroSub:
      "OSINT dashboard - public AIS, Global Fishing Watch, official registries. AIS gaps inside protected waters are flagged automatically.",
    ctaPrimary: "Open the tracker",
    ctaHowItWorks: "How it works",
    alertsHeading: "Active alerts",
    alertsLead:
      "Vessels currently classified CRITICAL or SUSPICIOUS by the pipeline. Click for full detail.",
    alertsEmpty: "No active alerts. The dashboard is on standby.",
    alertsSeenAgo: "Last position",
    alertsViewAll: "View the full fleet →",
    missionsHeading: "Four campaigns tracked",
    missionsLead:
      "One OSINT pipeline covers four fronts where industrial fleets operate at the edge - or inside - protected waters: Antarctic krill, commercial whaling, Galápagos, West Africa.",
    missionsCount: "{count} vessels",
    missionsLink: "View the fleet →",
    missions: {
      krill: {
        title: "Antarctic krill",
        blurb:
          "CCAMLR Convention Area - industrial fishing at the base of the Antarctic food web. Aker BioMarine and the Chinese fleet concentrate effort around the Peninsula.",
      },
      whaling: {
        title: "Commercial whaling",
        blurb:
          "Japan (Kangei Maru) and Iceland (Hvalur 8 and 9) continue commercial whaling outside the IWC's 1986 moratorium.",
      },
      iuuGalapagos: {
        title: "Galápagos · IUU",
        blurb:
          "Chinese squid jiggers mass at the boundary of the Galápagos Marine Reserve every year. Peak effort runs August to November.",
      },
      iuuWestAfrica: {
        title: "West Africa · IUU",
        blurb:
          "Chinese and Russian super-trawlers across the EEZs of Senegal, Mauritania and Guinea. Documented collapse of local artisanal fisheries.",
      },
    },
    methodHeading: "Method and limits",
    methodLead:
      "Three steps, all traceable. No opinion: only public data, cross-checked.",
    methodCollect: {
      title: "Collect",
      body: "Public AIS via AISStream, Global Fishing Watch profiles, official registries (CCAMLR, OFAC, ITF). Local DuckDB cache, zero proprietary data.",
    },
    methodDetect: {
      title: "Detect",
      body: "Geofence intersection with protected areas, AIS-gap classification, transhipment score (six weighted signals capped at 0.90), severity tier.",
    },
    methodPublish: {
      title: "Publish",
      body: "Live dashboard, weekly reproducible HTML reports, Discord and Slack alerts routed per mission. Auditable calibration, GPL-3 source.",
    },
    disclaimerHeading: "Investigation, not verdict",
    disclaimer:
      "Investigative tool, not legal evidence. Every alert requires independent verification (photographs, manifests, witness statements) before publication or public action.",
    aboutLink: "Read the full project page →",
    secondaryHeading: "Going further",
    secondaryPlaybook: "Investigator playbook",
    secondaryCalibration: "Score calibration",
    secondarySource: "Source code",
  },
  vessels: {
    title: "Tracked vessels",
    lead: "Every industrial vessel currently tracked by krill-watch across the four campaigns. Status, zones and live positions are provided by the companion OSINT service.",
    embedTitle: "Live tracker",
    embedBody:
      "The interactive map above is powered by krill-watch. Click any vessel for its detailed track, event log and zone alerts.",
    embedCta: "Open the full tracker →",
    fleetHeading: "Tracked vessels",
    missionKrill: "Krill fishing (CCAMLR)",
    missionWhaling: "Commercial whaling (IWC sanctuaries)",
    missionGalapagos: "Galápagos - Chinese squid jiggers",
    missionWestAfrica: "West Africa - distant-water super-trawlers",
    missionIuuFishing: "IUU fishing",
  },
  vesselDetail: {
    backLink: "← Back to fleet",
    liveData: "Live data from krill-watch",
    noEvents: "No events recorded in the current window.",
    eventLogHeading: "Event log",
    incidentsHeading: "Documented incidents",
    incidentsEmpty: "No curated incidents linked to this vessel yet.",
    incidentConfidenceHigh: "High confidence",
    incidentConfidenceMedium: "Medium confidence",
    incidentConfidenceLow: "Low confidence",
    incidentSourcesLabel: "Sources",
    windowLabel: "Window",
    flagLabel: "Flag",
    eventFilter: {
      all: "All",
      zoneEntered: "Zone entered",
      zoneLeft: "Zone left",
      aisGap: "AIS gap",
      aisSeen: "AIS seen",
      severityChanged: "Severity changed",
    },
  },
  about: {
    pageTitle: "The project, in full",
    pageLead:
      "Why krill-watch exists, what's at stake behind the campaigns we track, how the tool collects its evidence, and where its limits are.",
    whyHeading: "Why this tool exists",
    whyBody:
      "krill-watch is a personal, independent open-source project built by a supporter of the Captain Paul Watson Foundation and Sea Shepherd campaigns, who cares deeply about IUU fishing. The tool makes industrial fleets visible inside marine protected areas, whale sanctuaries, and the exclusive economic zones of states that lack the resources to monitor them. It is built in support of CPWF and Sea Shepherd's field work - but is in no way officially affiliated with either organisation. The tool's role is not to judge: it is to document, and to put the elements in the hands of investigators, journalists and regulators who can act.",
    stakesHeading: "What's at stake",
    stakesLead:
      "Four campaigns, four ecosystems, four regulatory frameworks. One collection pipeline.",
    stakeKrill: {
      title: "Antarctic krill",
      body: "Krill is the keystone species of the Southern Ocean: food for whales, penguins, seals and fish. Industrial fishing has intensified there since 2010, led by Aker BioMarine (Norway) and a fast-growing Chinese fleet. Effort concentrates around the Antarctic Peninsula, immediately outside the proposed marine protected areas - proposals still blocked inside CCAMLR.",
    },
    stakeWhaling: {
      title: "Commercial whaling",
      body: "The IWC moratorium has been in force since 1986. Three nations openly oppose it: Japan (which left the IWC in 2019), Iceland and Norway. The Kangei Maru - a Japanese factory whaler launched in 2024 - and the Icelandic catchers Hvalur 8 and 9 are the most-watched vessels. Entry into an IWC sanctuary is the headline signal.",
    },
    stakeIuuGalapagos: {
      title: "Galápagos",
      body: "Every year between August and November, several hundred Chinese squid jiggers mass at the boundary of the Galápagos Marine Reserve. Parts of this fleet escape any jurisdiction, and several documented incursions into the protected area have occurred. Pingtan-affiliated reefers are the logistics nodes.",
    },
    stakeIuuWestAfrica: {
      title: "West Africa",
      body: "For the past twenty years, the EEZs of Senegal, Mauritania and Guinea have been under pressure from Chinese and Russian super-trawlers. EJF and Greenpeace have documented the collapse of local artisanal fisheries and the resulting food insecurity. AIS transparency is weaker there than elsewhere.",
    },
    whatHeading: "What krill-watch does",
    whatLead:
      "Three steps, all traceable: collect public sources, automatically detect anomalies, publish reproducible evidence.",
    sourcesHeading: "Sources and methodology",
    sourcesLead:
      "No private data. Everything is publicly verifiable and everything is cited.",
    limitsHeading: "Limits",
    limitsBody:
      "AIS can be switched off, or suffer satellite blind spots: a missing signal is not proof of inactivity. MMSI numbers can be spoofed. Scores and alerts are investigative leads, not verdicts. Nothing produced here is usable on its own in court - independent artefacts are required (photographs, manifests, witness statements, satellite imagery with chain of custody).",
    glossaryHeading: "Glossary",
    glossaryLead:
      "The hoverable acronyms across the site link back to this section.",
    backHome: "← Back to home",
  },
  footer: {
    tagline:
      "Independent open-source OSINT tool tracking industrial fleets inside protected waters.",
    disclaimer:
      "Personal, independent project built by a supporter. No affiliation with the Captain Paul Watson Foundation or Sea Shepherd - krill-watch is inspired by and supports their campaigns, but is not officially part of them.",
    sources: "Sources",
    project: "The project",
    about: "About",
    rights: "All rights reserved.",
    health: {
      online: "API online",
      offline: "API offline",
      gfwAge: "GFW snapshot",
      aisLive: "AIS live",
      aisOff: "AIS disabled",
      version: "version",
    },
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "Learn more",
  },
  severity: {
    critical: "Critical",
    suspicious: "Suspicious",
    watch: "Watch",
    normal: "Normal",
    criticalDesc:
      "Inside a protected area or matching a sanctions list. Requires immediate verification.",
    suspiciousDesc:
      "AIS gap, abnormal behaviour, or operator already flagged. Close monitoring.",
    watchDesc:
      "Notable activity without a strong indicator. The vessel stays under observation.",
    normalDesc: "Activity consistent with registries and authorised zones.",
  },
  states: {
    loading: "Loading live data…",
    offline:
      "OSINT service unreachable. Pages show cached data until the feed comes back.",
    empty: "No active alerts. The dashboard is on standby.",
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
