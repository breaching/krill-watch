// Hero hybrid headline builder — pure function, no I/O.
// Converts a snapshot of live krill-watch counts into a 3-part bilingual
// phrase used at the top of the home page. Tested by eye (deterministic).

import type { Locale } from "@/lib/i18n";

export type HeadlineSeverity =
  | "CRITICAL"
  | "SUSPICIOUS"
  | "WATCH"
  | "NORMAL"
  | "CPWF"
  | "UNKNOWN";

export type HeadlineInput = {
  vesselsBySeverity: Partial<Record<HeadlineSeverity, number>>;
  hottestZone: { code: string; vesselCount: number } | null;
  totalCritical: number;
  totalSuspicious: number;
  totalTracked: number;
};

export type Headline = {
  tag: string;
  main: string;
  mainAccent: string;
};

export function buildHeadline(input: HeadlineInput, locale: Locale): Headline {
  const { totalCritical, totalSuspicious, totalTracked, hottestZone } = input;

  if (totalCritical >= 1 && hottestZone && hottestZone.vesselCount >= 1) {
    const count = hottestZone.vesselCount;
    if (locale === "fr") {
      return {
        tag: `MAINTENANT · CCAMLR ${hottestZone.code}`,
        main: `${count} ${plural(count, "chalutier industriel", "chalutiers industriels")}`,
        mainAccent: "en zone protégée antarctique.",
      };
    }
    return {
      tag: `RIGHT NOW · CCAMLR ${hottestZone.code}`,
      main: `${count} industrial ${plural(count, "trawler", "trawlers")}`,
      mainAccent: "inside protected Antarctic waters.",
    };
  }

  if (totalSuspicious >= 1) {
    if (locale === "fr") {
      return {
        tag: "CETTE SEMAINE",
        main: `${totalSuspicious} ${plural(totalSuspicious, "navire", "navires")}`,
        mainAccent: "avec un comportement suspect en zone CCAMLR.",
      };
    }
    return {
      tag: "THIS WEEK",
      main: `${totalSuspicious} ${plural(totalSuspicious, "vessel", "vessels")}`,
      mainAccent: "exhibiting suspicious behaviour in CCAMLR waters.",
    };
  }

  if (locale === "fr") {
    return {
      tag: "VEILLE CONTINUE",
      main: `${totalTracked} ${plural(totalTracked, "navire industriel suivi", "navires industriels suivis")}`,
      mainAccent: "en zones marines protégées.",
    };
  }
  return {
    tag: "CONTINUOUS WATCH",
    main: `${totalTracked} industrial ${plural(totalTracked, "vessel tracked", "vessels tracked")}`,
    mainAccent: "across marine protected areas.",
  };
}

function plural(n: number, singular: string, plural: string): string {
  return n === 1 ? singular : plural;
}
