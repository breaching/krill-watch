import type { Headline } from "@/lib/headline-builder";

export function HeroHeadline({ headline }: { headline: Headline }) {
  return (
    <div className="hero-headline">
      <p
        className="inline-flex items-center gap-2 text-[0.7rem] uppercase tracking-[0.16em] font-semibold rounded-full px-3 py-1 border"
        style={{
          color: "var(--color-accent)",
          borderColor: "color-mix(in srgb, var(--color-accent) 40%, transparent)",
          background: "color-mix(in srgb, var(--color-accent) 8%, transparent)",
          fontFamily: "var(--font-mono)",
        }}
      >
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)] animate-pulse"
        />
        {headline.tag}
      </p>
      <h1 className="mt-6 text-4xl md:text-6xl font-bold leading-[1.05] max-w-4xl">
        <span>{headline.main}</span>{" "}
        <span className="text-[color:var(--color-accent)]">
          {headline.mainAccent}
        </span>
      </h1>
      <style>{`
        .hero-headline {
          animation: hero-fade-up 220ms ease-out both;
        }
        @keyframes hero-fade-up {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0);   }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-headline { animation: none; }
        }
      `}</style>
    </div>
  );
}

export default HeroHeadline;
