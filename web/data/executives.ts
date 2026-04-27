// Public-facing executives at companies driving Antarctic krill extraction
// or distribution. All names and titles are public corporate disclosures.
// Email patterns are inferred from company conventions and used ONLY for
// civic pressure — generic press / investor / consumer relations addresses.
// Do NOT add personal/private addresses.

export type Executive = {
  id: string;
  name: string;
  title: string;
  company: string;
  companySlug: string;
  contactEmails: string[]; // generic corporate inboxes
  linkedin?: string;
  twitter?: string;
  publicQuote?: { en: string; fr: string; sourceUrl: string };
};

export const EXECUTIVES: Executive[] = [
  {
    id: "matts-johansen",
    name: "Matts Johansen",
    title: "CEO",
    company: "Aker BioMarine / The QRILL Company",
    companySlug: "aker-biomarine",
    contactEmails: ["post@akerbiomarine.com", "ir@akerbiomarine.com"],
    linkedin: "https://www.linkedin.com/in/matts-johansen-7b1a4b1/",
    publicQuote: {
      en: "Called the Bandero ramming a 'terrorist attack' and the 'first ramming of a fishing vessel in over a decade'.",
      fr: "A qualifié l'opération du Bandero d'« attaque terroriste » et de « premier éperonnage d'un navire de pêche en plus d'une décennie ».",
      sourceUrl:
        "https://www.washingtonpost.com/business/2026/04/01/antarctica-watson-krill-trawler-collision-whaling/",
    },
  },
  {
    id: "kristian-rokke",
    name: "Kristian Røkke",
    title: "Chair, Aker BioMarine",
    company: "Aker BioMarine",
    companySlug: "aker-biomarine",
    contactEmails: ["post@akerbiomarine.com"],
  },
  {
    id: "kris-licht",
    name: "Kris Licht",
    title: "CEO, Reckitt (parent of MegaRed Krill Oil)",
    company: "Reckitt",
    companySlug: "reckitt",
    contactEmails: ["corporate.responsibility@reckitt.com", "investor.relations@reckitt.com"],
  },
  {
    id: "ron-vachris",
    name: "Ron Vachris",
    title: "CEO, Costco Wholesale (Kirkland Signature krill oil)",
    company: "Costco",
    companySlug: "costco",
    contactEmails: ["sustainability@costco.com", "investor@costco.com"],
  },
  {
    id: "alexandre-bompard",
    name: "Alexandre Bompard",
    title: "PDG, Carrefour (vend du saumon nourri au krill)",
    company: "Carrefour",
    companySlug: "carrefour",
    contactEmails: ["service.consommateurs@carrefour.com", "presse_groupe@carrefour.com"],
  },
  {
    id: "ken-murphy",
    name: "Ken Murphy",
    title: "Group CEO, Tesco",
    company: "Tesco",
    companySlug: "tesco",
    contactEmails: ["customer.service@tesco.co.uk"],
  },
  {
    id: "regis-hassiotis",
    name: "Régis Hassiotis",
    title: "CEO, BioMar Group (aquafeed using Aker QRILL)",
    company: "BioMar",
    companySlug: "biomar",
    contactEmails: ["sustainability@biomar.com"],
  },
  {
    id: "therese-log-bergjord",
    name: "Therese Log Bergjord",
    title: "CEO, Skretting (aquafeed using Aker QRILL)",
    company: "Skretting",
    companySlug: "skretting",
    contactEmails: ["sustainability@skretting.com"],
  },
];
