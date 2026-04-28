import Link from "next/link";
import { type Locale } from "@/lib/i18n";
import { GLOSSARY, glossaryAnchor, type GlossaryKey } from "@/lib/glossary";

type Props = {
  term: GlossaryKey;
  locale: Locale;
  children?: React.ReactNode;
};

// Inline acronym affordance:
// - <abbr> carries the accessible expansion (native screen-reader behaviour)
// - wrapped in <a> so mobile users (no hover) can tap to reach the glossary
// - dotted underline tells sighted users it's a help target, not a link
export function Acronym({ term, locale, children }: Props) {
  const entry = GLOSSARY[term];
  const expansion = entry.expansion[locale];
  const definition = entry.definition[locale];
  const tooltip = `${expansion} — ${definition}`;
  return (
    <Link
      href={`/${locale}/about#${glossaryAnchor(term)}`}
      className="acronym"
      title={tooltip}
    >
      <abbr title={tooltip} className="acronym">
        {children ?? term}
      </abbr>
    </Link>
  );
}
