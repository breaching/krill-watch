"use client";

import * as React from "react";
import Link from "next/link";
import { type Locale } from "@/lib/i18n";
import { GLOSSARY, glossaryAnchor, type GlossaryKey } from "@/lib/glossary";
import { cn } from "@/lib/utils";

type Props = {
  term: GlossaryKey;
  locale: Locale;
  children?: React.ReactNode;
  className?: string;
};

// Inline acronym affordance that grows beyond the original hover-only
// tooltip:
//   - Desktop: hover still surfaces the native tooltip via the title attr.
//     Click pins the popover open until clicked again or focus leaves.
//   - Mobile: tap toggles the popover. Tap outside closes it. The popover
//     contains a "More →" link to the full /about glossary entry, so the
//     navigation use-case the legacy <Link> covered is preserved.
//   - A11y: rendered as a real <button>, with aria-expanded / aria-controls
//     and the abbr semantics retained inside.
export function Acronym({ term, locale, children, className }: Props) {
  const entry = GLOSSARY[term];
  const expansion = entry.expansion[locale];
  const definition = entry.definition[locale];
  const tooltip = `${expansion} — ${definition}`;
  const popoverId = React.useId();

  const [open, setOpen] = React.useState(false);
  const wrapperRef = React.useRef<HTMLSpanElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const moreLabel = locale === "fr" ? "Voir le glossaire →" : "See glossary →";

  return (
    <span ref={wrapperRef} className="relative inline">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        title={tooltip}
        onClick={(e) => {
          // Acronym is sometimes embedded inside a parent <a> (e.g. inside the
          // LiveStatusBanner card link). Without stopPropagation, clicking the
          // tooltip toggle would trigger the surrounding link instead of opening
          // the popover.
          e.stopPropagation();
          e.preventDefault();
          setOpen((o) => !o);
        }}
        className={cn(
          "acronym bg-transparent border-0 p-0 cursor-help align-baseline inline",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] rounded-sm",
          className,
        )}
      >
        <abbr title={tooltip} className="acronym">
          {children ?? term}
        </abbr>
      </button>
      {open ? (
        <span
          id={popoverId}
          role="dialog"
          className={cn(
            "absolute z-30 left-0 top-full mt-1 w-72 max-w-[80vw]",
            "rounded-md border border-[color:var(--color-border)] bg-[color:var(--color-surface)] shadow-lg",
            "p-3 text-left text-sm font-normal normal-case",
          )}
          style={{ letterSpacing: 0 }}
        >
          <span className="block text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] mb-1">
            {expansion}
          </span>
          <span className="block text-[color:var(--color-text)] leading-relaxed">
            {definition}
          </span>
          <Link
            href={`/${locale}/about#${glossaryAnchor(term)}`}
            className="block mt-2 text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
            onClick={() => setOpen(false)}
          >
            {moreLabel}
          </Link>
        </span>
      ) : null}
    </span>
  );
}
