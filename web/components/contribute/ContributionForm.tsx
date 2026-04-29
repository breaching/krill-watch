"use client";

import * as React from "react";
import { PhotoUpload } from "./PhotoUpload";
import { ContributionSuccess } from "./ContributionSuccess";

const MIN_DESC = 50;

type Category = "vessel-sighting" | "transhipment" | "ais-anomaly" | "other";

const STRINGS = {
  fr: {
    sectionType: "Type de signalement",
    sectionDetails: "Détails de l'observation",
    sectionContact: "Contact (optionnel)",
    sectionConfirm: "Soumission",
    types: {
      "vessel-sighting": {
        label: "Observation directe d'un navire",
        icon: "🚢",
      },
      transhipment: {
        label: "Transbordement suspect en mer",
        icon: "🔄",
      },
      "ais-anomaly": {
        label: "Anomalie AIS (coupure, identité erronée)",
        icon: "📡",
      },
      other: {
        label: "Autre (témoignage, document)",
        icon: "📝",
      },
    },
    vesselName: "Nom du navire (si connu)",
    vesselImo: "IMO",
    vesselMmsi: "MMSI",
    observedAt: "Date et heure d'observation (UTC)",
    observedLat: "Latitude",
    observedLon: "Longitude",
    description: "Description détaillée",
    descHelp: `Décrivez ce que vous avez observé, où, quand, ce qui vous a alerté. Minimum ${MIN_DESC} caractères.`,
    descShort: `Encore au moins {n} caractère(s) requis.`,
    contactEmail: "Email (pour vous recontacter si besoin)",
    contactName: "Nom (optionnel)",
    consent:
      "Je certifie que les informations fournies sont sincères. Je comprends que krill-watch peut publier ces données après vérification.",
    submit: "Envoyer le signalement",
    sending: "Envoi en cours…",
    error:
      "Erreur lors de la soumission. Veuillez réessayer dans quelques instants.",
  },
  en: {
    sectionType: "Type of report",
    sectionDetails: "Observation details",
    sectionContact: "Contact (optional)",
    sectionConfirm: "Submit",
    types: {
      "vessel-sighting": {
        label: "Direct vessel sighting",
        icon: "🚢",
      },
      transhipment: {
        label: "Suspected at-sea transhipment",
        icon: "🔄",
      },
      "ais-anomaly": {
        label: "AIS anomaly (gap, spoofing)",
        icon: "📡",
      },
      other: {
        label: "Other (testimony, document)",
        icon: "📝",
      },
    },
    vesselName: "Vessel name (if known)",
    vesselImo: "IMO",
    vesselMmsi: "MMSI",
    observedAt: "Observation date & time (UTC)",
    observedLat: "Latitude",
    observedLon: "Longitude",
    description: "Detailed description",
    descHelp: `Describe what you observed, where, when, what raised your concern. Minimum ${MIN_DESC} characters.`,
    descShort: `{n} more character(s) required.`,
    contactEmail: "Email (so we can reach back if needed)",
    contactName: "Name (optional)",
    consent:
      "I certify that the information provided is truthful. I understand krill-watch may publish this data after verification.",
    submit: "Submit report",
    sending: "Submitting…",
    error:
      "Submission error. Please try again in a moment.",
  },
} as const;

type Props = { locale: "fr" | "en" };

type FormState = {
  category: Category;
  vesselName: string;
  vesselImo: string;
  vesselMmsi: string;
  observedAt: string;
  observedLat: string;
  observedLon: string;
  description: string;
  contactEmail: string;
  contactName: string;
  photo: File | null;
  consent: boolean;
};

const INITIAL: FormState = {
  category: "vessel-sighting",
  vesselName: "",
  vesselImo: "",
  vesselMmsi: "",
  observedAt: "",
  observedLat: "",
  observedLon: "",
  description: "",
  contactEmail: "",
  contactName: "",
  photo: null,
  consent: false,
};

export function ContributionForm({ locale }: Props) {
  const t = STRINGS[locale];
  const [state, setState] = React.useState<FormState>(INITIAL);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState<{
    id: string;
    short_id: string;
  } | null>(null);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setState((s) => ({ ...s, [key]: value }));
  };

  const descLeft = Math.max(0, MIN_DESC - state.description.trim().length);
  const canSubmit =
    !submitting && descLeft === 0 && state.consent;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    const fd = new FormData();
    fd.append("category", state.category);
    fd.append("description", state.description.trim());
    if (state.contactEmail.trim()) fd.append("contact_email", state.contactEmail.trim());
    if (state.contactName.trim()) fd.append("contact_name", state.contactName.trim());
    if (state.vesselName.trim()) fd.append("vessel_name", state.vesselName.trim());
    if (state.vesselImo.trim()) fd.append("vessel_imo", state.vesselImo.trim());
    if (state.vesselMmsi.trim()) fd.append("vessel_mmsi", state.vesselMmsi.trim());
    if (state.observedAt) fd.append("observed_at", new Date(state.observedAt).toISOString());
    if (state.observedLat) fd.append("observed_lat", state.observedLat);
    if (state.observedLon) fd.append("observed_lon", state.observedLon);
    if (state.photo) fd.append("photo", state.photo, state.photo.name);

    try {
      const res = await fetch("/api/contribute", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) {
        const detail = await res.text();
        setError(detail || t.error);
        setSubmitting(false);
        return;
      }
      const json = (await res.json()) as { id: string; short_id: string };
      setSubmitted(json);
    } catch (err) {
      setError((err as Error).message || t.error);
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <ContributionSuccess
        shortId={submitted.short_id}
        contactProvided={Boolean(state.contactEmail.trim())}
        locale={locale}
      />
    );
  }

  const showVesselFields =
    state.category === "vessel-sighting" ||
    state.category === "transhipment" ||
    state.category === "ais-anomaly";
  const showPositionFields =
    state.category === "vessel-sighting" || state.category === "transhipment";

  return (
    <form onSubmit={onSubmit} className="space-y-10">
      <Section title={t.sectionType}>
        <fieldset className="grid sm:grid-cols-2 gap-3">
          <legend className="sr-only">{t.sectionType}</legend>
          {(Object.keys(t.types) as Category[]).map((cat) => {
            const checked = state.category === cat;
            return (
              <label
                key={cat}
                className={`flex items-center gap-3 cursor-pointer rounded-lg border px-4 py-3 ${
                  checked
                    ? "border-[color:var(--color-accent)] bg-[color:var(--color-accent)]/10"
                    : "border-[color:var(--color-border)] hover:border-[color:var(--color-text-muted)]"
                }`}
              >
                <input
                  type="radio"
                  name="category"
                  value={cat}
                  checked={checked}
                  onChange={() => update("category", cat)}
                  className="sr-only"
                />
                <span aria-hidden className="text-2xl">
                  {t.types[cat].icon}
                </span>
                <span className="text-sm">{t.types[cat].label}</span>
              </label>
            );
          })}
        </fieldset>
      </Section>

      <Section title={t.sectionDetails}>
        <div className="grid sm:grid-cols-2 gap-4">
          {showVesselFields && (
            <>
              <Field label={t.vesselName}>
                <input
                  type="text"
                  value={state.vesselName}
                  onChange={(e) => update("vesselName", e.currentTarget.value)}
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label={t.vesselImo}>
                  <input
                    type="text"
                    value={state.vesselImo}
                    onChange={(e) => update("vesselImo", e.currentTarget.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label={t.vesselMmsi}>
                  <input
                    type="text"
                    value={state.vesselMmsi}
                    onChange={(e) => update("vesselMmsi", e.currentTarget.value)}
                    className={inputClass}
                  />
                </Field>
              </div>
            </>
          )}
          <Field label={t.observedAt}>
            <input
              type="datetime-local"
              value={state.observedAt}
              onChange={(e) => update("observedAt", e.currentTarget.value)}
              className={inputClass}
            />
          </Field>
          {showPositionFields && (
            <div className="grid grid-cols-2 gap-4">
              <Field label={t.observedLat}>
                <input
                  type="number"
                  step="0.0001"
                  value={state.observedLat}
                  onChange={(e) => update("observedLat", e.currentTarget.value)}
                  className={inputClass}
                />
              </Field>
              <Field label={t.observedLon}>
                <input
                  type="number"
                  step="0.0001"
                  value={state.observedLon}
                  onChange={(e) => update("observedLon", e.currentTarget.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
        </div>

        <div className="mt-6">
          <Field label={t.description}>
            <textarea
              value={state.description}
              onChange={(e) => update("description", e.currentTarget.value)}
              rows={6}
              className={`${inputClass} resize-y`}
              required
              minLength={MIN_DESC}
            />
            <p className="mt-1 text-xs text-[color:var(--color-text-muted)]">
              {descLeft > 0 ? t.descShort.replace("{n}", String(descLeft)) : t.descHelp}
            </p>
          </Field>
        </div>

        <div className="mt-6">
          <PhotoUpload
            value={state.photo}
            onChange={(f) => update("photo", f)}
            locale={locale}
          />
        </div>
      </Section>

      <Section title={t.sectionContact}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t.contactEmail}>
            <input
              type="email"
              value={state.contactEmail}
              onChange={(e) => update("contactEmail", e.currentTarget.value)}
              className={inputClass}
              autoComplete="email"
            />
          </Field>
          <Field label={t.contactName}>
            <input
              type="text"
              value={state.contactName}
              onChange={(e) => update("contactName", e.currentTarget.value)}
              className={inputClass}
              autoComplete="name"
            />
          </Field>
        </div>
      </Section>

      <Section title={t.sectionConfirm}>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={state.consent}
            onChange={(e) => update("consent", e.currentTarget.checked)}
            className="mt-1"
          />
          <span className="text-sm text-[color:var(--color-text-muted)]">
            {t.consent}
          </span>
        </label>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-6 py-3 rounded-lg bg-[color:var(--color-accent)] text-[#06080d] text-sm font-mono uppercase tracking-wider font-bold hover:bg-[color:var(--color-accent-soft)] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? t.sending : t.submit}
          </button>
          {error && (
            <p className="text-sm text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
        </div>
      </Section>
    </form>
  );
}

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] text-sm focus:outline-none focus:border-[color:var(--color-accent)]";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-[color:var(--color-text-muted)]">
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
        {label}
      </span>
      {children}
    </label>
  );
}

export default ContributionForm;
