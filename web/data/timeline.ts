// Public timeline of the Krill Wars campaign and the broader fight.
// Every entry must be sourceable. Date format: YYYY-MM-DD.

export type TimelineKind = "campaign" | "policy" | "industry" | "science" | "win";

export type TimelineEvent = {
  date: string;
  kind: TimelineKind;
  title: { en: string; fr: string };
  body: { en: string; fr: string };
  source: { name: string; url: string };
};

export const TIMELINE: TimelineEvent[] = [
  {
    date: "2022-09-22",
    kind: "campaign",
    title: {
      en: "Captain Paul Watson Foundation founded",
      fr: "Création de la Captain Paul Watson Foundation",
    },
    body: {
      en: "After leaving Sea Shepherd, Paul Watson establishes a new 501(c)(3) in Delaware to continue direct-action ocean conservation.",
      fr: "Après son départ de Sea Shepherd, Paul Watson fonde une nouvelle association à Delaware pour continuer la conservation océanique en action directe.",
    },
    source: {
      name: "Wikipedia — Paul Watson",
      url: "https://en.wikipedia.org/wiki/Paul_Watson",
    },
  },
  {
    date: "2024-10-25",
    kind: "policy",
    title: {
      en: "CCAMLR-43 fails to extend Antarctic MPAs",
      fr: "La CCAMLR-43 échoue à étendre les zones marines protégées",
    },
    body: {
      en: "Russia and China block the East Antarctic and Antarctic Peninsula MPA proposals for the eighth consecutive year.",
      fr: "La Russie et la Chine bloquent pour la huitième année consécutive les propositions de ZMP pour l'Antarctique de l'Est et la péninsule.",
    },
    source: {
      name: "ASOC",
      url: "https://www.asoc.org/advocacy/marine-protected-areas/",
    },
  },
  {
    date: "2025-10-30",
    kind: "policy",
    title: {
      en: "CCAMLR-44 stalemate, krill quota exhausted",
      fr: "Impasse à la CCAMLR-44, quota krill épuisé",
    },
    body: {
      en: "The 620,000 t catch limit is hit for the first time, triggering an emergency closure. Spatial-distribution measure CM 51-07 expired in 2024 and was not replaced — meaning the entire 2026 catch can concentrate where penguins and whales feed.",
      fr: "Le quota de 620 000 t est atteint pour la première fois, déclenchant une fermeture d'urgence. La mesure de répartition spatiale CM 51-07, expirée en 2024, n'est pas remplacée — toutes les prises 2026 peuvent donc se concentrer là où manchots et baleines se nourrissent.",
    },
    source: {
      name: "Mongabay — CCAMLR-44",
      url: "https://news.mongabay.com/2025/11/antarctic-conservation-summit-closes-with-stalemate-on-mpas-krill-fishing-rules/",
    },
  },
  {
    date: "2025-10-15",
    kind: "campaign",
    title: {
      en: "Watson announces Krill Wars at Monaco Press Club",
      fr: "Watson annonce Krill Wars au Monaco Press Club",
    },
    body: {
      en: "Paul Watson presents the krill industry as the most urgent fight for ocean wildlife: 'We saved the whales — now they're being threatened by these krill harvesters.'",
      fr: "Paul Watson présente l'industrie du krill comme le combat le plus urgent : « Nous avons sauvé les baleines — elles sont à présent menacées par ces pêcheurs de krill. »",
    },
    source: {
      name: "Monaco Life",
      url: "https://monacolife.net/interview-ocean-warrior-captain-paul-watson/",
    },
  },
  {
    date: "2026-02-15",
    kind: "campaign",
    title: {
      en: "M/V Bandero departs Australia for the Southern Ocean",
      fr: "Le M/V Bandero quitte l'Australie pour l'océan Austral",
    },
    body: {
      en: "Joint CPWF + Sea Shepherd France operation. The Bandero, a fast intervention vessel, sails to confront the krill fleet around the Antarctic Peninsula.",
      fr: "Opération conjointe CPWF + Sea Shepherd France. Le Bandero, navire d'intervention rapide, met le cap sur la péninsule antarctique pour confronter la flotte krill.",
    },
    source: {
      name: "CPWF — Operation Krill Wars",
      url: "https://www.paulwatsonfoundation.org/operation-krill-wars/",
    },
  },
  {
    date: "2026-03-31",
    kind: "campaign",
    title: {
      en: "Bandero confronts Aker trawlers in Bransfield Strait",
      fr: "Le Bandero confronte les trawlers Aker dans le détroit de Bransfield",
    },
    body: {
      en: "Five-hour confrontation against Antarctic Endurance and Antarctic Sea. Net-shredder devices deployed to disable trawler nets. The Bandero collides at low speed with the port side of Antarctic Sea.",
      fr: "Confrontation de cinq heures contre l'Antarctic Endurance et l'Antarctic Sea. Déploiement de net-shredders pour neutraliser les filets. Le Bandero heurte à faible vitesse le flanc bâbord de l'Antarctic Sea.",
    },
    source: {
      name: "CBS News",
      url: "https://www.cbsnews.com/news/activist-ship-collides-krill-trawler-antarctica-captain-paul-watson-foundation/",
    },
  },
  {
    date: "2026-04-01",
    kind: "industry",
    title: {
      en: "Aker CEO calls action a 'terrorist attack'",
      fr: "Le PDG d'Aker qualifie l'action d'« attaque terroriste »",
    },
    body: {
      en: "Aker BioMarine CEO Matts Johansen condemns the Bandero confrontation as a 'terrorist attack' — language that triggered international media coverage and visibility for the krill issue.",
      fr: "Matts Johansen, PDG d'Aker BioMarine, qualifie l'opération du Bandero d'« attaque terroriste » — un vocabulaire qui a déclenché une couverture médiatique internationale et une visibilité inédite pour le sujet krill.",
    },
    source: {
      name: "Washington Post",
      url: "https://www.washingtonpost.com/business/2026/04/01/antarctica-watson-krill-trawler-collision-whaling/",
    },
  },
  {
    date: "2025-09-01",
    kind: "win",
    title: {
      en: "Holland & Barrett — first UK retailer to drop krill oil",
      fr: "Holland & Barrett — premier distributeur UK à retirer le krill oil",
    },
    body: {
      en: "After a sustained Greenpeace UK campaign that generated tens of thousands of customer emails, the major UK health-food chain Holland & Barrett becomes the first UK retailer to withdraw from the krill market — proof that consumer pressure works.",
      fr: "Après une campagne Greenpeace UK ayant généré des dizaines de milliers d'emails clients, la chaîne britannique Holland & Barrett devient le premier distributeur UK à se retirer du marché du krill — preuve que la pression consommateur fonctionne.",
    },
    source: {
      name: "Oceanographic Magazine",
      url: "https://oceanographicmagazine.com/news/holland-barrett-is-first-uk-retailer-to-withdraw-from-krill-market/",
    },
  },
];
