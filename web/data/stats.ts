// Headline statistics. Each must cite a verifiable source.
// All figures verified against public reporting as of April 2026.

export type Stat = {
  id: string;
  value: string;
  label: { en: string; fr: string };
  source: { name: string; url: string };
};

export const HEADLINE_STATS: Stat[] = [
  {
    id: "total-catch-2025",
    value: "620,000 t",
    label: {
      en: "Antarctic krill caught in 2025 — the catch limit was reached for the first time, triggering an emergency closure.",
      fr: "Krill antarctique pêché en 2025 — la limite de capture a été atteinte pour la première fois, déclenchant une fermeture d'urgence.",
    },
    source: {
      name: "Mongabay — CCAMLR 2025",
      url: "https://news.mongabay.com/2025/11/antarctic-conservation-summit-closes-with-stalemate-on-mpas-krill-fishing-rules/",
    },
  },
  {
    id: "aker-share",
    value: "≈ 64 %",
    label: {
      en: "of global Antarctic krill catch is taken by a single Norwegian company: Aker BioMarine / The QRILL Company.",
      fr: "des prises mondiales de krill antarctique sont effectuées par une seule compagnie norvégienne : Aker BioMarine / The QRILL Company.",
    },
    source: {
      name: "SeafoodSource",
      url: "https://www.seafoodsource.com/news/supply-trade/aker-qrill-company-to-build-fourth-krill-fishing-vessel-with-tersan-shipyard",
    },
  },
  {
    id: "mpa-blocked",
    value: "10+ years",
    label: {
      en: "the Antarctic Peninsula MPA proposal has been blocked at CCAMLR — by Russia and China — while industrial fishing intensifies right where penguins feed.",
      fr: "la proposition de zone marine protégée pour la péninsule antarctique est bloquée à la CCAMLR — par la Russie et la Chine — pendant que la pêche industrielle s'intensifie là où les manchots se nourrissent.",
    },
    source: {
      name: "ASOC — CCAMLR-44 outcomes",
      url: "https://www.asoc.org/advocacy/marine-protected-areas/",
    },
  },
  {
    id: "penguins-decline",
    value: "up to −77 %",
    label: {
      en: "drop in chinstrap penguin colonies on the Antarctic Peninsula and Elephant Island over the last 50 years — a collapse linked to krill scarcity around their feeding grounds.",
      fr: "chute des colonies de manchots à jugulaire de la péninsule antarctique et de l'île Éléphant sur les 50 dernières années — un effondrement lié à la rareté du krill autour de leurs zones de nourrissage.",
    },
    source: {
      name: "Greenpeace — Antarctic penguin colonies decline",
      url: "https://www.greenpeace.org/international/press-release/28556/antarctic-penguin-colonies-decline-by-as-much-as-77-in-last-50-years/",
    },
  },
  {
    id: "shelf-distribution",
    value: "68 %",
    label: {
      en: "of the world's 50 largest retailers stock products containing Antarctic krill — most consumers have no idea.",
      fr: "des 50 plus grands distributeurs mondiaux vendent des produits contenant du krill antarctique — la plupart des consommateurs l'ignorent.",
    },
    source: {
      name: "Changing Markets — Krill, Baby, Krill",
      url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
    },
  },
  {
    id: "whale-dependency",
    value: "up to 16 t",
    label: {
      en: "of krill an adult blue whale can eat in a single day during the Antarctic feeding season (Stanford / NHM, 2021) — yet industrial ships hunt the same shoals.",
      fr: "de krill qu'une baleine bleue adulte peut ingérer en une seule journée pendant la saison de nourrissage antarctique (Stanford / NHM, 2021) — pourtant les navires industriels chassent les mêmes bancs.",
    },
    source: {
      name: "Natural History Museum — what blue whales eat",
      url: "https://www.nhm.ac.uk/discover/quick-questions/what-do-blue-whales-eat.html",
    },
  },
];
