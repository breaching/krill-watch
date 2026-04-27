// Brands and retailers with documented exposure to Antarctic krill.
// Status meaning:
//   "uses"      — confirmed Antarctic krill in product line, current as of April 2026
//   "supplies"  — sources from a krill-using producer (e.g. salmon fed Aker QRILL)
//   "dropped"   — publicly committed to stop / removed product
//   "free"      — verified krill-free competitor in same category
// Every status MUST cite a public source.

export type BrandCategory =
  | "supplement"
  | "salmon-farmer"
  | "retailer"
  | "pet-food"
  | "aquafeed"
  | "krill-fisher";

export type BrandStatus = "uses" | "supplies" | "dropped" | "free";

export type Brand = {
  slug: string;
  name: string;
  parent?: string;
  category: BrandCategory;
  countries: string[];
  status: BrandStatus;
  summary: { en: string; fr: string };
  sources: { name: string; url: string }[];
  executiveIds?: string[]; // FK to executives.ts
  alternatives?: string[]; // slugs of "free" alternatives
};

export const BRANDS: Brand[] = [
  // ---------- KRILL FISHERS (the source of the problem) ----------
  {
    slug: "aker-biomarine",
    name: "Aker BioMarine / The QRILL Company",
    category: "krill-fisher",
    countries: ["NO"],
    status: "uses",
    summary: {
      en: "Norwegian operator behind ~64% of global Antarctic krill catch. Owns Antarctic Endurance, Antarctic Sea, Saga Sea, Antarctic Provider — a fourth purpose-built vessel is under construction at Tersan (Turkey). Sells under Superba™ (human supplements), QRILL Aqua (fish feed), QRILL Pet (pet food).",
      fr: "Opérateur norvégien responsable d'environ 64 % des prises mondiales de krill antarctique. Propriétaire des Antarctic Endurance, Antarctic Sea, Saga Sea, Antarctic Provider — un quatrième navire est en construction chez Tersan (Turquie). Marques : Superba™ (compléments), QRILL Aqua (alimentation poisson), QRILL Pet (animaux).",
    },
    sources: [
      {
        name: "SeafoodSource — Aker fourth vessel",
        url: "https://www.seafoodsource.com/news/supply-trade/aker-qrill-company-to-build-fourth-krill-fishing-vessel-with-tersan-shipyard",
      },
      {
        name: "The QRILL Company — fleet",
        url: "https://www.theqrillcompany.com/fleet",
      },
    ],
    executiveIds: ["matts-johansen", "kristian-rokke"],
  },
  {
    slug: "china-national-fisheries",
    name: "China National Fisheries Corporation",
    category: "krill-fisher",
    countries: ["CN"],
    status: "uses",
    summary: {
      en: "China now operates the world's largest krill fleet (since 2025), with vessels including Fu Yuan Yu 9199, Fu Xing Hai, Hua Xiang 9, and the new 140 m Yongli (1,000 t/day capacity). China is pushing CCAMLR to raise the catch limit to 668,101 t.",
      fr: "La Chine exploite désormais la plus grande flotte krill au monde (depuis 2025) avec entre autres Fu Yuan Yu 9199, Fu Xing Hai, Hua Xiang 9, et le nouveau Yongli (140 m, 1 000 t/jour). Pékin pousse la CCAMLR à relever le quota à 668 101 t.",
    },
    sources: [
      {
        name: "Pulitzer Center — Krill catastrophe",
        url: "https://pulitzercenter.org/stories/krill-catastrophe-crucial-antarctic-creature-doomed-geopolitics-and-overfishing",
      },
    ],
  },

  // ---------- SUPPLEMENT BRANDS ----------
  {
    slug: "megared",
    name: "MegaRed Krill Oil",
    parent: "Reckitt (formerly Schiff Nutrition)",
    category: "supplement",
    countries: ["US", "UK", "EU"],
    status: "uses",
    summary: {
      en: "Best-selling krill oil brand in the US. Sourced from Aker BioMarine's Superba™ since 2011, when Schiff signed a long-term supply deal — now under Reckitt ownership.",
      fr: "Première marque de krill oil aux États-Unis. Approvisionnée chez Aker BioMarine (Superba™) depuis 2011 via un accord long terme — désormais propriété de Reckitt.",
    },
    sources: [
      {
        name: "Business Wire — Schiff x Aker supply deal",
        url: "https://www.businesswire.com/news/home/20110706005542/en/Schiff-Nutrition-and-Aker-BioMarine-Sign-Long-Term-Krill-Oil-Supply-Agreement",
      },
    ],
    executiveIds: ["kris-licht"],
    alternatives: ["nordic-naturals-fish-oil", "algae-omega-3"],
  },
  {
    slug: "kirkland-krill-oil",
    name: "Kirkland Signature Krill Oil 500 mg",
    parent: "Costco",
    category: "supplement",
    countries: ["US", "CA", "UK"],
    status: "uses",
    summary: {
      en: "Costco's private-label krill oil — sold in 160-softgel bottles. Independent supply-chain analyses link Kirkland Signature krill products to Aker BioMarine Superba™.",
      fr: "Marque distributeur de Costco — vendue en flacons de 160 capsules. Les analyses publiques de la supply chain rattachent les produits krill Kirkland Signature à Aker BioMarine Superba™.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    executiveIds: ["ron-vachris"],
    alternatives: ["nordic-naturals-fish-oil", "algae-omega-3"],
  },
  {
    slug: "now-foods-krill",
    name: "NOW Foods Neptune Krill Oil",
    category: "supplement",
    countries: ["US", "EU"],
    status: "uses",
    summary: {
      en: "Krill oil supplement sold in major US health-food chains. Sourced from Antarctic catch certified by MSC — a label heavily contested by conservation NGOs for greenwashing krill fisheries.",
      fr: "Complément vendu dans les chaînes de santé US. Krill antarctique certifié MSC — label vivement contesté par les ONG de conservation pour son rôle de greenwashing.",
    },
    sources: [
      {
        name: "Greenpeace — License to Krill",
        url: "https://www.greenpeace.org/international/story/7070/license-to-krill/",
      },
    ],
    alternatives: ["nordic-naturals-fish-oil", "algae-omega-3"],
  },

  // ---------- AQUAFEED ----------
  {
    slug: "biomar",
    name: "BioMar Group",
    category: "aquafeed",
    countries: ["DK", "NO", "CL", "EC"],
    status: "uses",
    summary: {
      en: "Major aquafeed manufacturer. Incorporates Aker QRILL Aqua krill meal into salmon and trout feed worldwide.",
      fr: "Fabricant d'aliments aquacoles. Incorpore la farine de krill Aker QRILL Aqua dans l'alimentation des saumons et truites à l'échelle mondiale.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    executiveIds: ["regis-hassiotis"],
  },
  {
    slug: "skretting",
    name: "Skretting (Nutreco)",
    category: "aquafeed",
    countries: ["NO", "NL", "GB"],
    status: "uses",
    summary: {
      en: "World's largest salmon-feed producer. Ran a 116-day Harstad trial with Aker replacing one third of fishmeal with 10% krill meal — a step that scales krill demand massively if rolled out.",
      fr: "Premier producteur mondial d'aliments saumon. A mené à Harstad un essai de 116 jours avec Aker remplaçant un tiers de la farine de poisson par 10 % de farine de krill — un pas qui démultiplie la demande de krill s'il est généralisé.",
    },
    sources: [
      {
        name: "Aker QRILL Aqua — Harstad krill meal trial",
        url: "https://www.qrillaqua.com/blog-and-news/krill-meal-supports-salmon-survival-and-growth-during-transfer-phase",
      },
    ],
    executiveIds: ["therese-log-bergjord"],
  },

  // ---------- SALMON FARMERS USING KRILL FEED ----------
  {
    slug: "bakkafrost",
    name: "Bakkafrost",
    category: "salmon-farmer",
    countries: ["FO", "GB"],
    status: "supplies",
    summary: {
      en: "Faroese salmon producer. Documented user of krill meal in salmon feed.",
      fr: "Producteur de saumon des Féroé. Utilisateur documenté de farine de krill.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    alternatives: ["mowi", "salmar"],
  },
  {
    slug: "cermaq",
    name: "Cermaq",
    category: "salmon-farmer",
    countries: ["NO", "CL", "CA"],
    status: "supplies",
    summary: {
      en: "Mitsubishi-owned salmon producer. Uses krill in feed.",
      fr: "Filiale saumon de Mitsubishi. Utilise du krill dans l'alimentation.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    alternatives: ["mowi", "salmar"],
  },
  {
    slug: "grieg-seafood",
    name: "Grieg Seafood",
    category: "salmon-farmer",
    countries: ["NO", "CA"],
    status: "supplies",
    summary: {
      en: "Norwegian salmon farmer using krill in feed.",
      fr: "Producteur norvégien de saumon utilisant du krill.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    alternatives: ["mowi", "salmar"],
  },
  {
    slug: "leroy-seafood",
    name: "Lerøy Seafood",
    category: "salmon-farmer",
    countries: ["NO"],
    status: "supplies",
    summary: {
      en: "Norwegian salmon producer using krill in feed.",
      fr: "Producteur norvégien de saumon utilisant du krill.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    alternatives: ["mowi", "salmar"],
  },

  // ---------- KRILL-FREE SALMON ALTERNATIVES ----------
  {
    slug: "mowi",
    name: "Mowi",
    category: "salmon-farmer",
    countries: ["NO", "CL", "CA", "GB"],
    status: "free",
    summary: {
      en: "World's largest salmon producer. Public commitment NOT to use Antarctic krill in feed.",
      fr: "Premier producteur mondial de saumon. Engagement public à NE PAS utiliser de krill antarctique dans l'alimentation.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
  },
  {
    slug: "salmar",
    name: "SalMar",
    category: "salmon-farmer",
    countries: ["NO"],
    status: "free",
    summary: {
      en: "Norwegian salmon producer that does not use Antarctic krill.",
      fr: "Producteur norvégien de saumon n'utilisant pas de krill antarctique.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
  },
  {
    slug: "cooke-aquaculture",
    name: "Cooke Aquaculture",
    category: "salmon-farmer",
    countries: ["CA", "US", "CL"],
    status: "free",
    summary: {
      en: "Canadian salmon producer that does not use Antarctic krill.",
      fr: "Producteur canadien de saumon n'utilisant pas de krill antarctique.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
  },

  // ---------- RETAILERS ----------
  {
    slug: "carrefour",
    name: "Carrefour",
    category: "retailer",
    countries: ["FR", "ES", "BE", "BR"],
    status: "supplies",
    summary: {
      en: "Sells salmon from producers using Antarctic krill feed. Has not committed to a krill-free salmon shelf.",
      fr: "Vend du saumon issu de producteurs utilisant du krill antarctique. N'a pas pris d'engagement saumon sans krill.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    executiveIds: ["alexandre-bompard"],
  },
  {
    slug: "lidl",
    name: "Lidl",
    category: "retailer",
    countries: ["DE", "FR", "ES", "GB"],
    status: "supplies",
    summary: {
      en: "Stocks salmon from krill-fed farms. No krill-free pledge.",
      fr: "Vend du saumon issu d'élevages nourris au krill. Aucun engagement.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
  },
  {
    slug: "tesco",
    name: "Tesco",
    category: "retailer",
    countries: ["GB"],
    status: "supplies",
    summary: {
      en: "UK's largest grocer. Sells krill-fed farmed salmon. Greenpeace UK is actively lobbying for a krill-free pledge — Holland & Barrett's withdrawal sets the precedent.",
      fr: "Premier distributeur britannique. Vend du saumon nourri au krill. Greenpeace UK milite activement pour un engagement — le retrait de Holland & Barrett a fait précédent.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
      {
        name: "Oceanographic Magazine — H&B withdrawal precedent",
        url: "https://oceanographicmagazine.com/news/holland-barrett-is-first-uk-retailer-to-withdraw-from-krill-market/",
      },
    ],
    executiveIds: ["ken-murphy"],
  },
  {
    slug: "costco",
    name: "Costco Wholesale",
    category: "retailer",
    countries: ["US", "CA", "GB", "FR"],
    status: "uses",
    summary: {
      en: "Sells the Kirkland Signature krill oil supplement, sourced from Aker BioMarine. Among the highest-volume krill-product retailers worldwide.",
      fr: "Vend le complément Kirkland Signature au krill, approvisionné chez Aker BioMarine. Parmi les distributeurs de produits krill aux plus gros volumes au monde.",
    },
    sources: [
      {
        name: "Changing Markets — Krill, Baby, Krill",
        url: "https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/",
      },
    ],
    executiveIds: ["ron-vachris"],
  },

  // ---------- DROPPED (WINS) ----------
  {
    slug: "holland-barrett",
    name: "Holland & Barrett",
    category: "retailer",
    countries: ["GB", "NL", "BE"],
    status: "dropped",
    summary: {
      en: "Major UK health-food retailer — the first UK retailer to withdraw from the krill market. Stopped selling krill oil products in 2025 after a Greenpeace UK campaign that generated tens of thousands of customer emails.",
      fr: "Grande chaîne de magasins santé britannique — premier distributeur UK à se retirer du marché du krill. A arrêté la vente de produits krill en 2025 après une campagne Greenpeace UK ayant généré des dizaines de milliers d'emails clients.",
    },
    sources: [
      {
        name: "Oceanographic Magazine — H&B first UK retailer to withdraw",
        url: "https://oceanographicmagazine.com/news/holland-barrett-is-first-uk-retailer-to-withdraw-from-krill-market/",
      },
    ],
  },

  // ---------- KRILL-FREE SUPPLEMENT ALTERNATIVES ----------
  {
    slug: "nordic-naturals-fish-oil",
    name: "Nordic Naturals Ultimate Omega",
    category: "supplement",
    countries: ["US", "EU"],
    status: "free",
    summary: {
      en: "Wild-caught sardine and anchovy oil — Friend of the Sea certified. Krill-free Omega-3 alternative.",
      fr: "Huile de sardines et d'anchois sauvages — certifié Friend of the Sea. Alternative Omega-3 sans krill.",
    },
    sources: [
      {
        name: "Nordic Naturals — Ultimate Omega product page",
        url: "https://www.nordic.com/products/ultimate-omega/",
      },
    ],
  },
  {
    slug: "algae-omega-3",
    name: "Algae-based Omega-3 (Nordic Naturals Algae Omega, Ultimate Omega Plant-Based)",
    category: "supplement",
    countries: ["US", "EU"],
    status: "free",
    summary: {
      en: "Vegan Omega-3 from cultured microalgae (DHA + EPA). Zero pressure on Antarctic ecosystems. Nordic Naturals is the #1 algae oil brand in the US.",
      fr: "Omega-3 vegan à partir de microalgues cultivées (DHA + EPA). Aucune pression sur l'écosystème antarctique. Nordic Naturals est la première marque d'huile d'algues aux États-Unis.",
    },
    sources: [
      {
        name: "Nordic Naturals — Algae Omega",
        url: "https://www.nordic.com/products/algae-omega/",
      },
      {
        name: "Nordic Naturals — Ultimate Omega Plant-Based",
        url: "https://www.nordic.com/products/ultimate-omega-plant-based/",
      },
    ],
  },
];

export const BRANDS_BY_SLUG: Record<string, Brand> = Object.fromEntries(
  BRANDS.map((b) => [b.slug, b])
);
