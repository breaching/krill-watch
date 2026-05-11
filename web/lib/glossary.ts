// Single source of truth for the acronyms used across the UI and the
// /about glossary section. Each entry has a full expansion (used for the
// browser tooltip) and a one-sentence plain-language definition (used in
// the dedicated glossary page on /about).

export type GlossaryTerm = {
  expansion: { fr: string; en: string };
  definition: { fr: string; en: string };
};

export const GLOSSARY = {
  AIS: {
    expansion: {
      fr: "Système d'identification automatique",
      en: "Automatic Identification System",
    },
    definition: {
      fr: "Émetteur radio embarqué qui diffuse en continu position, cap et identité du navire. Obligatoire au-delà de 300 tonneaux. Peut être éteint pour échapper à la surveillance.",
      en: "Onboard radio transponder broadcasting position, course and identity. Mandatory above 300 GT. Can be switched off to evade monitoring.",
    },
  },
  CCAMLR: {
    expansion: {
      fr: "Commission pour la conservation de la faune et la flore marines de l'Antarctique",
      en: "Commission for the Conservation of Antarctic Marine Living Resources",
    },
    definition: {
      fr: "Traité international qui régit la pêche dans l'océan Austral. Délivre les licences pour la pêche au krill et publie les listes de navires INN.",
      en: "International treaty governing fishing in the Southern Ocean. Issues krill fishing licences and publishes IUU vessel lists.",
    },
  },
  IUU: {
    expansion: {
      fr: "Pêche illégale, non déclarée et non réglementée (INN)",
      en: "Illegal, Unreported, Unregulated fishing",
    },
    definition: {
      fr: "Pêche conduite en violation des règles d'un État côtier ou d'un traité international, ou en dehors de tout cadre déclaratif. Première menace mondiale pour les pêcheries.",
      en: "Fishing conducted in violation of a coastal State's rules or an international treaty, or outside any reporting framework. The leading threat to global fisheries.",
    },
  },
  MPA: {
    expansion: {
      fr: "Aire marine protégée (AMP)",
      en: "Marine Protected Area",
    },
    definition: {
      fr: "Zone océanique où certaines activités humaines - dont souvent la pêche - sont restreintes ou interdites pour protéger les écosystèmes.",
      en: "Ocean area where some human activities - often including fishing - are restricted or banned to protect ecosystems.",
    },
  },
  GFW: {
    expansion: {
      fr: "Global Fishing Watch",
      en: "Global Fishing Watch",
    },
    definition: {
      fr: "ONG qui agrège AIS et imagerie satellite pour rendre visible l'activité de pêche industrielle mondiale. Source de données ouverte utilisée par krill-watch.",
      en: "NGO aggregating AIS and satellite imagery to make global industrial fishing activity visible. Open data source used by krill-watch.",
    },
  },
  EEZ: {
    expansion: {
      fr: "Zone économique exclusive (ZEE)",
      en: "Exclusive Economic Zone",
    },
    definition: {
      fr: "Bande de 200 milles marins (370 km) au-delà de la côte où l'État riverain a juridiction sur l'exploitation des ressources marines.",
      en: "200-nautical-mile (370 km) belt beyond a coastline where the coastal State holds jurisdiction over marine resource use.",
    },
  },
  FOC: {
    expansion: {
      fr: "Pavillon de complaisance",
      en: "Flag of Convenience",
    },
    definition: {
      fr: "Immatriculation d'un navire dans un État qui applique peu de règles sociales ou environnementales. Liste tenue par l'ITF.",
      en: "Registering a vessel under a State that enforces few labour or environmental rules. List maintained by the ITF.",
    },
  },
  RFMO: {
    expansion: {
      fr: "Organisation régionale de gestion des pêches (ORGP)",
      en: "Regional Fisheries Management Organization",
    },
    definition: {
      fr: "Traité multilatéral qui gère la pêche d'une région ou d'une espèce (ex. CCAMLR pour le krill antarctique, CICTA pour le thon atlantique).",
      en: "Multilateral treaty governing fishing in a region or for a species (e.g. CCAMLR for Antarctic krill, ICCAT for Atlantic tuna).",
    },
  },
  IWC: {
    expansion: {
      fr: "Commission baleinière internationale (CBI)",
      en: "International Whaling Commission",
    },
    definition: {
      fr: "Traité de 1946 régulant la chasse à la baleine. Moratoire commercial en vigueur depuis 1986. Le Japon en est sorti en 2019, l'Islande et la Norvège y restent mais s'opposent au moratoire.",
      en: "1946 treaty regulating whaling. Commercial moratorium in force since 1986. Japan withdrew in 2019; Iceland and Norway remain but object to the moratorium.",
    },
  },
  IMO: {
    expansion: {
      fr: "Organisation maritime internationale (OMI)",
      en: "International Maritime Organization",
    },
    definition: {
      fr: "Agence ONU qui attribue à chaque navire un numéro unique à 7 chiffres, conservé toute sa vie même en cas de changement de pavillon ou de nom.",
      en: "UN agency that assigns every vessel a unique 7-digit number, kept for life even after flag or name changes.",
    },
  },
  MMSI: {
    expansion: {
      fr: "Maritime Mobile Service Identity",
      en: "Maritime Mobile Service Identity",
    },
    definition: {
      fr: "Identifiant à 9 chiffres associé à l'émetteur AIS d'un navire. Lié au pavillon courant - il change si le navire est ré-immatriculé.",
      en: "9-digit identifier tied to a vessel's AIS transponder. Linked to the current flag - it changes if the vessel is re-registered.",
    },
  },
  OSINT: {
    expansion: {
      fr: "Renseignement en sources ouvertes",
      en: "Open-Source Intelligence",
    },
    definition: {
      fr: "Méthode d'enquête qui n'utilise que des sources publiquement accessibles : AIS, registres, journalisme, satellite ouvert.",
      en: "Investigative method using only publicly accessible sources: AIS, registries, journalism, open satellite imagery.",
    },
  },
  "dark fleet": {
    expansion: {
      fr: "Flotte fantôme",
      en: "Dark fleet",
    },
    definition: {
      fr: "Navires opérant volontairement sans émettre leur position AIS pour échapper à la surveillance, souvent en zones disputées ou pour contourner des sanctions.",
      en: "Vessels deliberately operating with AIS off to evade tracking, often in disputed waters or to bypass sanctions.",
    },
  },
  transhipment: {
    expansion: {
      fr: "Transbordement",
      en: "Transhipment",
    },
    definition: {
      fr: "Transfert de cargaison entre navires en mer, sans passage par un port. Souvent utilisé pour blanchir des prises issues de la pêche INN.",
      en: "Transfer of cargo between vessels at sea, with no port call. Frequently used to launder catches from IUU fishing.",
    },
  },
  reefer: {
    expansion: {
      fr: "Navire frigorifique",
      en: "Refrigerated cargo vessel",
    },
    definition: {
      fr: "Cargo réfrigéré qui collecte les prises des chalutiers en mer pour les livrer à terre. Nœud logistique des transbordements INN.",
      en: "Refrigerated cargo ship that collects catches from trawlers at sea and delivers them ashore. The logistical node of IUU transhipment.",
    },
  },
  "trigger closure": {
    expansion: {
      fr: "Fermeture déclenchée",
      en: "Trigger closure",
    },
    definition: {
      fr: "Fermeture immédiate d'une pêcherie CCAMLR dès que le quota saisonnier est atteint. Annoncée par notification - les navires doivent quitter la zone sous 48 h.",
      en: "Immediate closure of a CCAMLR fishery once the seasonal quota is reached. Announced by notification - vessels must leave the area within 48 h.",
    },
  },
  "beneficial owner": {
    expansion: {
      fr: "Propriétaire bénéficiaire",
      en: "Beneficial owner",
    },
    definition: {
      fr: "Personne physique ou morale qui détient réellement le contrôle économique d'un navire, derrière les sociétés-écran et les pavillons de complaisance.",
      en: "The natural or legal person actually controlling a vessel economically, behind shell companies and flags of convenience.",
    },
  },
  subarea: {
    expansion: {
      fr: "Sous-zone CCAMLR",
      en: "CCAMLR subarea",
    },
    definition: {
      fr: "Découpage de la zone de Convention CCAMLR en sous-régions (48.1, 48.2, 88.1, etc.), chacune avec son propre quota et son propre suivi.",
      en: "CCAMLR Convention Area subdivision (48.1, 48.2, 88.1, etc.), each with its own quota and monitoring.",
    },
  },
} as const satisfies Record<string, GlossaryTerm>;

export type GlossaryKey = keyof typeof GLOSSARY;

export const GLOSSARY_ORDER: GlossaryKey[] = [
  "OSINT",
  "AIS",
  "MMSI",
  "IMO",
  "GFW",
  "CCAMLR",
  "IWC",
  "RFMO",
  "MPA",
  "EEZ",
  "IUU",
  "FOC",
  "dark fleet",
  "transhipment",
  "reefer",
  "trigger closure",
  "beneficial owner",
  "subarea",
];

export function glossaryAnchor(term: string): string {
  return `glossary-${term.toLowerCase()}`;
}
