import Link from "next/link";

const STRINGS = {
  fr: {
    title: "Merci.",
    body: (id: string) =>
      `Votre signalement a été reçu (#${id}). Nous le passerons en revue dans les sept jours.`,
    contactNote:
      "Vous avez fourni un email - nous vous recontacterons si nous avons besoin de plus de contexte.",
    home: "← Retour à l'accueil",
  },
  en: {
    title: "Thank you.",
    body: (id: string) =>
      `Your report has been received (#${id}). We'll review it within seven days.`,
    contactNote:
      "You provided an email - we'll reach back if we need more context.",
    home: "← Back to home",
  },
} as const;

type Props = {
  shortId: string;
  contactProvided: boolean;
  locale: "fr" | "en";
};

export function ContributionSuccess({
  shortId,
  contactProvided,
  locale,
}: Props) {
  const t = STRINGS[locale];
  return (
    <div
      role="status"
      className="rounded-2xl border border-[color:var(--color-good)] bg-[color:var(--color-surface)] p-8"
    >
      <div className="flex items-center gap-3 mb-4">
        <span
          aria-hidden
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[color:var(--color-good)] text-[#06080d] text-2xl font-bold"
        >
          ✓
        </span>
        <h2 className="text-2xl font-bold tracking-tight">{t.title}</h2>
      </div>
      <p className="text-base leading-relaxed">{t.body(shortId)}</p>
      {contactProvided && (
        <p className="mt-3 text-sm text-[color:var(--color-text-muted)]">
          {t.contactNote}
        </p>
      )}
      <div className="mt-6">
        <Link
          href={`/${locale}`}
          className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
        >
          {t.home}
        </Link>
      </div>
    </div>
  );
}

export default ContributionSuccess;
