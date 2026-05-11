// Public-record vessels tracked by krill-watch across CPWF campaigns.
// Authoritative live tracking lives in the Python OSINT service; this static
// list powers the SSG vessel-detail pages and the catalogue.

export type VesselMission =
  | "krill"
  | "whaling"
  | "galapagos"
  | "west_africa"
  | "iuu_fishing";

export type Vessel = {
  name: string;
  imo?: string;
  flag: string;
  operator: string;
  mission: VesselMission;
  notes: { en: string; fr: string };
};

export const VESSELS: Vessel[] = [
  {
    name: "Antarctic Endurance",
    imo: "9806079",
    flag: "NO",
    operator: "Aker BioMarine",
    mission: "krill",
    notes: {
      en: "130 m, built 2019 at VARD - the largest purpose-built krill trawler in the world. Confronted by the Bandero on 31 March 2026.",
      fr: "130 m, livré en 2019 par VARD - le plus gros chalutier krill purpose-built au monde. Confronté par le Bandero le 31 mars 2026.",
    },
  },
  {
    name: "Antarctic Sea",
    imo: "9180478",
    flag: "NO",
    operator: "Aker BioMarine",
    mission: "krill",
    notes: {
      en: "Built 1999, refitted 2009. Hit at low speed by the Bandero's hull on 31 March 2026 during a confrontation in the Bransfield Strait.",
      fr: "Construit en 1999, refondu en 2009. Heurté à faible vitesse par la coque du Bandero le 31 mars 2026 lors de la confrontation dans le détroit de Bransfield.",
    },
  },
  {
    name: "Saga Sea",
    imo: "7349521",
    flag: "NO",
    operator: "Aker BioMarine",
    mission: "krill",
    notes: {
      en: "Built 1974, refitted 2005. Long-running krill trawler.",
      fr: "Construit 1974, refondu 2005. Chalutier krill historique.",
    },
  },
  {
    name: "Antarctic Provider",
    flag: "NO",
    operator: "Aker BioMarine",
    mission: "krill",
    notes: {
      en: "Cargo support vessel for at-sea transhipment of frozen krill product.",
      fr: "Cargo de soutien pour le transbordement en mer de krill congelé.",
    },
  },
  {
    name: "Fu Yuan Yu 9199",
    flag: "CN",
    operator: "China National Fisheries",
    mission: "krill",
    notes: {
      en: "One of the highest-fishing-hours vessels in 2025 across the krill fleet (~1,737 hours over 90 days, per Global Fishing Watch).",
      fr: "L'un des navires aux plus hauts volumes d'heures de pêche en 2025 sur la flotte krill (~1 737 h sur 90 j, source Global Fishing Watch).",
    },
  },
  {
    name: "Yongli",
    flag: "CN",
    operator: "China National Fisheries",
    mission: "krill",
    notes: {
      en: "New 140 m trawler entering service early 2026, 1,000 t/day processing capacity.",
      fr: "Nouveau chalutier de 140 m mis en service début 2026, capacité 1 000 t/jour.",
    },
  },
  {
    name: "M/V Bandero",
    flag: "CPWF",
    operator: "Captain Paul Watson Foundation / Sea Shepherd France",
    mission: "krill",
    notes: {
      en: "CPWF intervention vessel. Led the 31 March 2026 confrontation.",
      fr: "Navire d'intervention CPWF. A mené la confrontation du 31 mars 2026.",
    },
  },
  {
    name: "Kangei Maru",
    flag: "JP",
    operator: "Kyodo Senpaku Kaisha",
    mission: "whaling",
    notes: {
      en: "Japanese factory whaler launched May 2024 in Shimonoseki - replaces the retired Nisshin Maru. 113 m, capable of catching and processing fin whales. Tracked because Japan resumed commercial whaling in 2019 after withdrawing from the IWC; entry into IWC sanctuaries is the headline signal.",
      fr: "Baleinier-usine japonais lancé en mai 2024 à Shimonoseki - remplace le Nisshin Maru retiré. 113 m, capable de capturer et traiter des rorquals communs. Suivi parce que le Japon a repris la chasse commerciale en 2019 après avoir quitté la CBI ; toute entrée dans les sanctuaires CBI est le signal principal.",
    },
  },
  {
    name: "Hvalur 8",
    flag: "IS",
    operator: "Hvalur hf",
    mission: "whaling",
    notes: {
      en: "Icelandic fin-whaling catcher operating June-September from Hvalfjörður. Iceland is one of three nations still conducting commercial whaling outside the IWC moratorium.",
      fr: "Baleinier islandais ciblant le rorqual commun, opère de juin à septembre depuis Hvalfjörður. L'Islande est l'un des trois pays poursuivant la chasse commerciale en dehors du moratoire CBI.",
    },
  },
  {
    name: "Hvalur 9",
    flag: "IS",
    operator: "Hvalur hf",
    mission: "whaling",
    notes: {
      en: "Sister vessel to Hvalur 8 - same season, same operational pattern.",
      fr: "Navire jumeau du Hvalur 8 - même saison, même schéma opérationnel.",
    },
  },
  {
    name: "Fu Yuan Yu Leng 999",
    flag: "CN",
    operator: "Pingtan Marine Enterprise",
    mission: "galapagos",
    notes: {
      en: "Galápagos campaign - Pingtan-affiliated reefer; the 2017 Galápagos arrest involved a sister vessel of this name. Tracked for incursions into the GMR / Galápagos EEZ buffer where the Chinese DWF squid-jigger fleet congregates each Aug-Nov.",
      fr: "Campagne Galápagos - reefer affilié à Pingtan ; l'arrestation de 2017 aux Galápagos impliquait un navire jumeau. Suivi pour incursions dans la GMR / la zone tampon ZEE des Galápagos, où la flotte chinoise de calamariers se masse chaque août-novembre.",
    },
  },
  {
    name: "Long Da 001",
    flag: "CN",
    operator: "Long Da Industrial",
    mission: "galapagos",
    notes: {
      en: "Galápagos campaign - representative Chinese squid jigger from the 300+ vessel fleet that fished at the GMR boundary during the 2020 Ecuador navy stand-off.",
      fr: "Campagne Galápagos - calamarier chinois représentatif de la flotte de 300+ navires impliquée dans la confrontation avec la marine équatorienne en 2020.",
    },
  },
  {
    name: "Hai Feng 718",
    flag: "CN",
    operator: "TBD",
    mission: "galapagos",
    notes: {
      en: "Galápagos campaign - representative Chinese squid jigger.",
      fr: "Campagne Galápagos - calamarier chinois représentatif.",
    },
  },
  {
    name: "Lurong Yuanyu 956",
    flag: "CN",
    operator: "Shandong Lurong Yuanyang Fishing",
    mission: "west_africa",
    notes: {
      en: "West Africa campaign - Lurong Yuanyu series operates extensively in Senegal and Mauritania EEZs, documented by EJF and Greenpeace as a vector of artisanal-fisheries collapse.",
      fr: "Campagne Afrique de l'Ouest - la série Lurong Yuanyu opère intensivement dans les ZEE du Sénégal et de la Mauritanie ; documentée par EJF et Greenpeace comme vecteur de l'effondrement des pêcheries artisanales.",
    },
  },
  {
    name: "Lurong Yuanyu 988",
    flag: "CN",
    operator: "Shandong Lurong Yuanyang Fishing",
    mission: "west_africa",
    notes: {
      en: "West Africa campaign - sister vessel to Lurong Yuanyu 956.",
      fr: "Campagne Afrique de l'Ouest - navire jumeau du Lurong Yuanyu 956.",
    },
  },
  {
    name: "Saltic Atlas",
    flag: "RU",
    operator: "TBD",
    mission: "west_africa",
    notes: {
      en: "West Africa campaign - representative Russian super-trawler in Mauritania EEZ. Russian fleet in West Africa is smaller than Chinese but historically less monitored.",
      fr: "Campagne Afrique de l'Ouest - super-chalutier russe représentatif dans la ZEE mauritanienne. La flotte russe est plus petite que la chinoise mais historiquement moins surveillée.",
    },
  },
];
