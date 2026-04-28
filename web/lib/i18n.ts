export type Locale = "fr" | "en";

export const LOCALES: Locale[] = ["fr", "en"];
export const DEFAULT_LOCALE: Locale = "fr";

export function isLocale(value: string | undefined): value is Locale {
  return value === "fr" || value === "en";
}

export type Dict = {
  nav: {
    home: string;
    brands: string;
    act: string;
    learn: string;
    vessels: string;
    about: string;
    donate: string;
  };
  home: {
    badge: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    statsHeading: string;
    timelineHeading: string;
    timelineLead: string;
    actHeading: string;
    actLead: string;
    actCard1Title: string;
    actCard1Body: string;
    actCard2Title: string;
    actCard2Body: string;
    actCard3Title: string;
    actCard3Body: string;
  };
  brands: {
    title: string;
    lead: string;
    filterAll: string;
    filterUses: string;
    filterSupplies: string;
    filterDropped: string;
    filterFree: string;
    statusUses: string;
    statusSupplies: string;
    statusDropped: string;
    statusFree: string;
    countryHeading: string;
    sourcesHeading: string;
    pressureCta: string;
    alternativesHeading: string;
  };
  brandDetail: {
    backLink: string;
    summary: string;
    sources: string;
    executives: string;
    contactCta: string;
    alternatives: string;
  };
  act: {
    title: string;
    lead: string;
    pickBrand: string;
    pickAudience: string;
    pickChannel: string;
    yourName: string;
    preview: string;
    sendEmail: string;
    sendTweet: string;
    sendLinkedIn: string;
    copy: string;
    copied: string;
    audienceSupplement: string;
    audienceSalmon: string;
    audienceInvestor: string;
    audienceRegulator: string;
    channelEmail: string;
    channelTweet: string;
    warningTitle: string;
    warningBody: string;
  };
  learn: {
    title: string;
    lead: string;
    section1Title: string;
    section1Body: string;
    section2Title: string;
    section2Body: string;
    section3Title: string;
    section3Body: string;
    section4Title: string;
    section4Body: string;
    sourcesTitle: string;
  };
  vessels: {
    title: string;
    lead: string;
    embedTitle: string;
    embedBody: string;
    embedCta: string;
    fleetHeading: string;
  };
  about: {
    title: string;
    lead: string;
    builtBy: string;
    relationToCpwf: string;
    sourcesNote: string;
    contributing: string;
    license: string;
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
    quickLinks: string;
    sources: string;
    rights: string;
  };
  common: {
    source: string;
    sources: string;
    learnMore: string;
    takeAction: string;
    readReport: string;
  };
};

const FR: Dict = {
  nav: {
    home: "Accueil",
    brands: "Marques",
    act: "Agir",
    learn: "Comprendre",
    vessels: "Navires",
    about: "À propos",
    donate: "Faire un don",
  },
  home: {
    badge: "Soutien à la campagne Krill Wars de la Captain Paul Watson Foundation",
    title: "Le krill antarctique nourrit la planète des baleines.",
    titleAccent: "L'industrie le transforme en complément alimentaire.",
    subtitle:
      "krill-free expose les marques, les navires et les décideurs derrière l'effondrement du krill antarctique. Et donne aux gens un moyen concret de faire pression — en un clic.",
    ctaPrimary: "Voir les marques exposées",
    ctaSecondary: "Envoyer un message maintenant",
    statsHeading: "Ce qui se joue, en chiffres",
    timelineHeading: "Krill Wars — chronologie",
    timelineLead:
      "De la fondation de la CPWF à la confrontation du 31 mars 2026 dans le détroit de Bransfield.",
    actHeading: "Agir prend deux minutes",
    actLead:
      "La page Krill Wars de la CPWF demande aux gens de contacter les pharmacies et les enseignes — sans leur dire qui contacter, ni comment. krill-free comble ce vide.",
    actCard1Title: "1. Trouver une marque",
    actCard1Body:
      "Une base navigable de marques et distributeurs avec exposition documentée au krill antarctique — et leurs alternatives sans krill.",
    actCard2Title: "2. Composer un message",
    actCard2Body:
      "Email pré-rédigé au PDG nommé. Tweet prêt à publier. Tu signes, tu envoies. Aucune donnée n'est stockée.",
    actCard3Title: "3. Voir l'impact",
    actCard3Body:
      "Holland & Barrett a retiré le krill oil après 45 000 emails. Boots aussi. La pression économique fonctionne — il faut juste l'outiller.",
  },
  brands: {
    title: "Index des marques",
    lead:
      "Toutes les marques listées ici ont une exposition publique et documentée au krill antarctique. Chaque entrée cite ses sources.",
    filterAll: "Toutes",
    filterUses: "Utilise du krill",
    filterSupplies: "Vend des produits liés",
    filterDropped: "A retiré (victoires)",
    filterFree: "Sans krill",
    statusUses: "Utilise du krill antarctique",
    statusSupplies: "Vend des produits issus du krill",
    statusDropped: "A retiré le krill — victoire",
    statusFree: "Sans krill antarctique",
    countryHeading: "Pays",
    sourcesHeading: "Sources",
    pressureCta: "Faire pression sur cette marque",
    alternativesHeading: "Alternatives sans krill",
  },
  brandDetail: {
    backLink: "← Retour à l'index des marques",
    summary: "Synthèse",
    sources: "Sources publiques",
    executives: "Dirigeants à contacter",
    contactCta: "Composer un message ciblé",
    alternatives: "Alternatives sans krill",
  },
  act: {
    title: "Composer un message",
    lead:
      "Choisis une cible, un public, un canal. Le message est pré-rédigé. Tu signes et tu envoies.",
    pickBrand: "Marque ciblée",
    pickAudience: "Tu écris en tant que…",
    pickChannel: "Canal",
    yourName: "Ton nom (apparaîtra dans la signature)",
    preview: "Aperçu",
    sendEmail: "Ouvrir mon mail",
    sendTweet: "Tweeter",
    sendLinkedIn: "Partager sur LinkedIn",
    copy: "Copier",
    copied: "Copié !",
    audienceSupplement: "Acheteur·se de compléments alimentaires",
    audienceSalmon: "Client·e d'une enseigne vendant du saumon",
    audienceInvestor: "Investisseur·se / actionnaire",
    audienceRegulator: "Citoyen·ne s'adressant à un régulateur",
    channelEmail: "Email",
    channelTweet: "Tweet",
    warningTitle: "Reste poli·e et factuel·le",
    warningBody:
      "La pression efficace est ferme et documentée. Pas d'insultes, pas de menaces — chaque sortie de rayon obtenue jusqu'ici l'a été par des messages courtois et massifs.",
  },
  learn: {
    title: "Pourquoi le krill ?",
    lead:
      "Une crevette de 6 cm. Un milliard de tonnes de biomasse. Le pivot de l'océan Austral. Et une industrie qui le broie pour l'aquaculture et les compléments.",
    section1Title: "Une espèce clé",
    section1Body:
      "Euphausia superba est la principale source de protéines de l'océan Austral. Les manchots, baleines bleues, phoques crabiers, otaries, calmars, poissons et oiseaux marins en dépendent — directement ou via leur chaîne alimentaire. Une baleine bleue adulte mange entre 1 et 4 tonnes de krill par jour pendant la saison de nourrissage.",
    section2Title: "Concentration localisée — où ça fait mal",
    section2Body:
      "L'industrie ne pêche pas partout : elle concentre ses efforts dans la péninsule antarctique, exactement là où les manchots à jugulaire et papous nourrissent leurs poussins, et où les baleines à bosse remontent. Les colonies de manchots à jugulaire d'Elephant Island ont chuté de 75 % depuis les années 1970.",
    section3Title: "L'échec institutionnel",
    section3Body:
      "La CCAMLR (Commission pour la conservation de la faune et de la flore marines de l'Antarctique) gère le krill par consensus — autant dire que la Russie et la Chine bloquent toute extension de zones protégées depuis dix ans. La mesure de répartition spatiale CM 51-07, qui interdisait de concentrer toutes les prises au même endroit, a expiré en 2024 sans être remplacée.",
    section4Title: "Le greenwashing MSC",
    section4Body:
      "Aker BioMarine et Rimfrost arborent le label « durable » MSC. Greenpeace, Pew, et même le WWF (cofondateur du MSC) dénoncent ce label : « durable » sur le papier, ravageur sur le terrain où des centaines de milliers de tonnes sont aspirées année après année dans les zones de nourrissage de la faune.",
    sourcesTitle: "Pour aller plus loin",
  },
  vessels: {
    title: "La flotte krill — qui pêche, qui s'oppose",
    lead:
      "Le tracking AIS en direct est assuré par krill-watch — outil OSINT compagnon. Cette page liste les navires actifs et leur opérateur.",
    embedTitle: "Suivi en direct via krill-watch",
    embedBody:
      "krill-watch est un dashboard OSINT complémentaire : il agrège les données AIS publiques, les événements de pêche Global Fishing Watch et les zones CCAMLR pour produire des cartes et rapports d'enquête.",
    embedCta: "Ouvrir krill-watch →",
    fleetHeading: "Navires industriels du krill",
  },
  about: {
    title: "À propos de krill-free",
    lead:
      "krill-free est un site indépendant construit en soutien à la Captain Paul Watson Foundation et à sa campagne Krill Wars. Il complète l'outil OSINT krill-watch en transformant l'attention en pression économique nominale sur les marques.",
    builtBy:
      "Construit par un·e bénévole. Code open-source sous GPL-3. Toute contribution — données, traductions, corrections — est bienvenue par pull request.",
    relationToCpwf:
      "Ce site n'est pas un site officiel de la CPWF. Il a été construit pour leur être utile et pour relayer leurs demandes au public — comme un mégaphone, pas comme un porte-parole.",
    sourcesNote:
      "Toute donnée présentée ici cite une source publique. Les chiffres et statuts sont à jour au mieux de notre connaissance ; signaler une erreur via un issue GitHub est la voie la plus rapide pour la corriger.",
    contributing: "Contribuer",
    license: "Licence",
  },
  vesselDetail: {
    backLink: "← Retour à la flotte",
    liveData: "Données en direct via krill-watch",
    noEvents: "Aucun événement dans cette période.",
    eventLogHeading: "Journal d'événements",
    windowLabel: "Fenêtre",
    eventFilter: {
      all: "Tout",
      zoneEntered: "Entrée de zone",
      zoneLeft: "Sortie de zone",
      aisGap: "Coupure AIS",
      aisSeen: "AIS repris",
      severityChanged: "Niveau changé",
    },
  },
  footer: {
    tagline: "Le krill nourrit l'océan. Pas l'industrie.",
    quickLinks: "Liens rapides",
    sources: "Sources & partenaires",
    rights: "Contenu open-source — réutilisez, traduisez, dupliquez.",
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "En savoir plus",
    takeAction: "Agir",
    readReport: "Lire le rapport",
  },
};

const EN: Dict = {
  nav: {
    home: "Home",
    brands: "Brands",
    act: "Act",
    learn: "Learn",
    vessels: "Vessels",
    about: "About",
    donate: "Donate",
  },
  home: {
    badge: "In support of the Captain Paul Watson Foundation's Krill Wars campaign",
    title: "Antarctic krill feeds the planet's whales.",
    titleAccent: "Industry turns it into a dietary supplement.",
    subtitle:
      "krill-free exposes the brands, vessels, and decision-makers behind the collapse of Antarctic krill — and gives people a one-click way to push back.",
    ctaPrimary: "See exposed brands",
    ctaSecondary: "Send a message now",
    statsHeading: "What's at stake, in numbers",
    timelineHeading: "Krill Wars — timeline",
    timelineLead:
      "From CPWF's founding to the 31 March 2026 confrontation in the Bransfield Strait.",
    actHeading: "Acting takes two minutes",
    actLead:
      "CPWF's Krill Wars page asks people to contact pharmacies and retailers — without telling them whom, or how. krill-free fills that gap.",
    actCard1Title: "1. Find a brand",
    actCard1Body:
      "A browsable database of brands and retailers with documented Antarctic-krill exposure — and their krill-free alternatives.",
    actCard2Title: "2. Compose a message",
    actCard2Body:
      "A pre-written email to the named CEO. A ready-to-post tweet. You sign, you send. We store nothing.",
    actCard3Title: "3. Watch the wins",
    actCard3Body:
      "Holland & Barrett dropped krill oil after 45,000 emails. Boots dropped it too. Consumer pressure works — it just needs the right tool.",
  },
  brands: {
    title: "Brand index",
    lead:
      "Every brand listed here has documented public exposure to Antarctic krill. Each entry cites its sources.",
    filterAll: "All",
    filterUses: "Uses krill",
    filterSupplies: "Sells krill-linked products",
    filterDropped: "Dropped (wins)",
    filterFree: "Krill-free",
    statusUses: "Uses Antarctic krill",
    statusSupplies: "Sells krill-derived products",
    statusDropped: "Dropped krill — a win",
    statusFree: "Antarctic krill-free",
    countryHeading: "Country",
    sourcesHeading: "Sources",
    pressureCta: "Pressure this brand",
    alternativesHeading: "Krill-free alternatives",
  },
  brandDetail: {
    backLink: "← Back to brand index",
    summary: "Summary",
    sources: "Public sources",
    executives: "Executives to contact",
    contactCta: "Compose a targeted message",
    alternatives: "Krill-free alternatives",
  },
  act: {
    title: "Compose a message",
    lead: "Pick a target, an audience, a channel. The message is pre-written. You sign and send.",
    pickBrand: "Target brand",
    pickAudience: "You're writing as a…",
    pickChannel: "Channel",
    yourName: "Your name (used in the signature)",
    preview: "Preview",
    sendEmail: "Open my mail app",
    sendTweet: "Tweet it",
    sendLinkedIn: "Share on LinkedIn",
    copy: "Copy",
    copied: "Copied!",
    audienceSupplement: "Supplement buyer",
    audienceSalmon: "Customer at a salmon retailer",
    audienceInvestor: "Investor / shareholder",
    audienceRegulator: "Citizen writing to a regulator",
    channelEmail: "Email",
    channelTweet: "Tweet",
    warningTitle: "Stay polite and factual",
    warningBody:
      "Effective pressure is firm and sourced. No insults, no threats — every shelf-pull so far has been won with courteous, mass messaging.",
  },
  learn: {
    title: "Why krill?",
    lead:
      "A six-centimetre shrimp. A billion tonnes of biomass. The keystone of the Southern Ocean. And an industry grinding it into salmon feed and softgels.",
    section1Title: "A keystone species",
    section1Body:
      "Euphausia superba is the main protein source of the Southern Ocean. Penguins, blue whales, crabeater seals, fur seals, squid, fish and seabirds depend on it — directly or through their food chain. An adult blue whale eats one to four tonnes of krill a day during the feeding season.",
    section2Title: "Concentrated catch — where it hurts",
    section2Body:
      "The industry doesn't fish everywhere: it concentrates on the Antarctic Peninsula, exactly where chinstrap and gentoo penguins feed their chicks, and where humpback whales return to feed. Chinstrap colonies on Elephant Island have collapsed by 75% since the 1970s.",
    section3Title: "Institutional failure",
    section3Body:
      "CCAMLR (the Commission for the Conservation of Antarctic Marine Living Resources) governs krill by consensus — meaning Russia and China have blocked every Marine Protected Area extension for ten years. The spatial-distribution measure CM 51-07, which prevented all catch concentrating in one place, expired in 2024 with no replacement.",
    section4Title: "MSC greenwashing",
    section4Body:
      "Aker BioMarine and Rimfrost wear the MSC 'sustainable' label. Greenpeace, Pew, and even the WWF (an MSC co-founder) condemn it: 'sustainable' on paper, devastating in the water where hundreds of thousands of tonnes are vacuumed every year out of wildlife feeding grounds.",
    sourcesTitle: "Read more",
  },
  vessels: {
    title: "The krill fleet — who fishes, who pushes back",
    lead:
      "Live AIS tracking is handled by krill-watch — the companion OSINT tool. This page lists the active vessels and their operators.",
    embedTitle: "Live tracking via krill-watch",
    embedBody:
      "krill-watch is a complementary OSINT dashboard: it aggregates public AIS data, Global Fishing Watch fishing events, and CCAMLR zones to produce maps and investigative reports.",
    embedCta: "Open krill-watch →",
    fleetHeading: "Industrial krill vessels",
  },
  about: {
    title: "About krill-free",
    lead:
      "krill-free is an independent site built in support of the Captain Paul Watson Foundation and its Krill Wars campaign. It complements the OSINT tool krill-watch by turning attention into named-and-shamed economic pressure on brands.",
    builtBy:
      "Built by a volunteer. Open-source under GPL-3. All contributions — data, translations, fixes — welcome via pull request.",
    relationToCpwf:
      "This site is not an official CPWF site. It was built to be useful to them and to relay their public asks — as a megaphone, not as a spokesperson.",
    sourcesNote:
      "Every figure and status here cites a public source. Numbers are current to the best of our knowledge; flagging an error via a GitHub issue is the fastest way to fix it.",
    contributing: "Contribute",
    license: "License",
  },
  vesselDetail: {
    backLink: "← Back to fleet",
    liveData: "Live data via krill-watch",
    noEvents: "No events in this period.",
    eventLogHeading: "Event log",
    windowLabel: "Window",
    eventFilter: {
      all: "All",
      zoneEntered: "Zone entered",
      zoneLeft: "Zone left",
      aisGap: "AIS gap",
      aisSeen: "AIS resumed",
      severityChanged: "Severity change",
    },
  },
  footer: {
    tagline: "Krill feeds the ocean. Not industry.",
    quickLinks: "Quick links",
    sources: "Sources & partners",
    rights: "Open content — reuse, translate, mirror.",
  },
  common: {
    source: "Source",
    sources: "Sources",
    learnMore: "Read more",
    takeAction: "Take action",
    readReport: "Read report",
  },
};

export const DICTIONARIES: Record<Locale, Dict> = { fr: FR, en: EN };

export function getDict(locale: Locale): Dict {
  return DICTIONARIES[locale];
}

export function localized<T>(value: { en: T; fr: T }, locale: Locale): T {
  return value[locale];
}
