// Public-record vessels tracked by krill-watch across CPWF campaigns.
// Authoritative live tracking lives in the Python OSINT service; this static
// list powers the SSG vessel-detail pages and the catalogue.

export type VesselMission = "krill" | "whaling" | "iuu_fishing";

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
      en: "130 m, built 2019 at VARD — the largest purpose-built krill trawler in the world. Confronted by the Bandero on 31 March 2026.",
      fr: "130 m, livré en 2019 par VARD — le plus gros chalutier krill purpose-built au monde. Confronté par le Bandero le 31 mars 2026.",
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
      en: "Japanese factory whaler launched May 2024 in Shimonoseki — replaces the retired Nisshin Maru. 113 m, capable of catching and processing fin whales. Tracked because Japan resumed commercial whaling in 2019 after withdrawing from the IWC; entry into IWC sanctuaries is the headline signal.",
      fr: "Baleinier-usine japonais lancé en mai 2024 à Shimonoseki — remplace le Nisshin Maru retiré. 113 m, capable de capturer et traiter des rorquals communs. Suivi parce que le Japon a repris la chasse commerciale en 2019 après avoir quitté la CBI ; toute entrée dans les sanctuaires CBI est le signal principal.",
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
      en: "Sister vessel to Hvalur 8 — same season, same operational pattern.",
      fr: "Navire jumeau du Hvalur 8 — même saison, même schéma opérationnel.",
    },
  },
];
