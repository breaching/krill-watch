import { type ReactNode } from "react";

type Props = {
  id?: string;
  heading: string;
  lead?: string;
  children: ReactNode;
};

export function AboutSection({ id, heading, lead, children }: Props) {
  return (
    <section id={id} className="py-12 scroll-mt-24 border-b border-[color:var(--color-border)] last:border-b-0">
      <h2 className="text-xl md:text-2xl font-bold">{heading}</h2>
      {lead && (
        <p className="text-[color:var(--color-text-muted)] max-w-3xl mt-2 mb-6 leading-relaxed">
          {lead}
        </p>
      )}
      <div className={lead ? "" : "mt-4"}>{children}</div>
    </section>
  );
}
