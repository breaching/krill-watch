import type { Locale } from "@/lib/i18n";

type Props = {
  locale: Locale;
  heading: string;
  body: string; // pre-rendered markdown -> HTML or raw text from P2-T06
};

const SECTION_LABEL = {
  fr: "Cadre légal & enjeu",
  en: "Legal frame & stakes",
} as const;

export function CampaignLegalFrame({ locale, heading, body }: Props) {
  return (
    <section className="px-5 py-16 max-w-3xl mx-auto">
      <p className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] mb-2">
        {SECTION_LABEL[locale]}
      </p>
      <h2 className="text-2xl md:text-3xl font-bold mb-4">{heading}</h2>
      <p className="text-[color:var(--color-text)] leading-relaxed whitespace-pre-line">
        {body}
      </p>
    </section>
  );
}

export default CampaignLegalFrame;
