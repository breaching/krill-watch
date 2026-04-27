"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { type Brand } from "@/data/brands";
import { type Executive } from "@/data/executives";
import { type MessageTemplate } from "@/data/messages";
import { getDict, type Locale } from "@/lib/i18n";

type AudienceKey = "supplement-buyer" | "salmon-shopper";
type ChannelKey = "email" | "tweet";

export function Composer({
  locale,
  brands,
  executives,
  templates,
  initialBrandSlug,
}: {
  locale: Locale;
  brands: Brand[];
  executives: Executive[];
  templates: MessageTemplate[];
  initialBrandSlug: string;
}) {
  const t = getDict(locale).act;
  const [brandSlug, setBrandSlug] = useState(initialBrandSlug);
  const [audience, setAudience] = useState<AudienceKey>("supplement-buyer");
  const [channel, setChannel] = useState<ChannelKey>("email");
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);

  const brand = useMemo(() => brands.find((b) => b.slug === brandSlug)!, [brandSlug, brands]);
  const executiveList = useMemo(
    () => executives.filter((e) => brand.executiveIds?.includes(e.id) ?? false),
    [executives, brand],
  );
  const primaryExec = executiveList[0];

  const template = useMemo(() => {
    return (
      templates.find((m) => m.audience === audience && m.channel === channel) ??
      templates.find((m) => m.audience === audience && m.channel === "email")
    );
  }, [templates, audience, channel]);

  const filledSubject = template?.subject
    ? interpolate(locale === "fr" ? template.subject.fr : template.subject.en, {
        brand: brand.name,
      })
    : "";
  const filledBody = template
    ? interpolate(locale === "fr" ? template.body.fr : template.body.en, {
        brand: brand.name,
        executive: primaryExec?.name ?? (locale === "fr" ? "Madame, Monsieur" : "Dear leadership"),
        name: name || (locale === "fr" ? "[Votre nom]" : "[Your name]"),
        handle: brand.slug,
      })
    : "";

  const mailto = useMemo(() => {
    const to = primaryExec?.contactEmails?.join(",") ?? "";
    const subject = encodeURIComponent(filledSubject);
    const body = encodeURIComponent(filledBody);
    return `mailto:${to}?subject=${subject}&body=${body}`;
  }, [primaryExec, filledSubject, filledBody]);

  const tweetUrl = useMemo(() => {
    const text = encodeURIComponent(filledBody);
    return `https://twitter.com/intent/tweet?text=${text}`;
  }, [filledBody]);

  const linkedinUrl = useMemo(() => {
    return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
      "https://krill-free.org/" + locale + "/brands/" + brand.slug,
    )}`;
  }, [brand.slug, locale]);

  async function copyToClipboard() {
    const text = channel === "email" ? `${filledSubject}\n\n${filledBody}` : filledBody;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="px-5 py-16 max-w-5xl mx-auto">
      <h1 className="text-3xl md:text-4xl font-bold">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-2 max-w-2xl">{t.lead}</p>

      <div className="card p-5 mt-6 bg-[color:var(--color-warn)]/5 border-[color:var(--color-warn)]/30">
        <p className="font-bold text-[color:var(--color-warn)] text-sm">⚠ {t.warningTitle}</p>
        <p className="text-xs text-[color:var(--color-text-muted)] mt-1">{t.warningBody}</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-8">
        {/* PICKER */}
        <div className="space-y-5">
          <Field label={t.pickBrand}>
            <select
              value={brandSlug}
              onChange={(e) => setBrandSlug(e.target.value)}
              className="form-input"
            >
              {brands.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t.pickAudience}>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AudienceKey)}
              className="form-input"
            >
              <option value="supplement-buyer">{t.audienceSupplement}</option>
              <option value="salmon-shopper">{t.audienceSalmon}</option>
            </select>
          </Field>

          <Field label={t.pickChannel}>
            <div className="flex gap-2">
              {(["email", "tweet"] as ChannelKey[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChannel(c)}
                  className={`flex-1 py-2 rounded-md border text-sm font-medium transition-colors ${
                    c === channel
                      ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)] bg-[color:var(--color-accent)]/10"
                      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)]"
                  }`}
                >
                  {c === "email" ? t.channelEmail : t.channelTweet}
                </button>
              ))}
            </div>
          </Field>

          <Field label={t.yourName}>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={locale === "fr" ? "Prénom Nom" : "First Last"}
              className="form-input"
            />
          </Field>

          {primaryExec && channel === "email" && (
            <div className="card p-4 text-sm">
              <p className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
                {locale === "fr" ? "Destinataire" : "Recipient"}
              </p>
              <p className="font-bold">{primaryExec.name}</p>
              <p className="text-[color:var(--color-text-muted)] text-xs">{primaryExec.title}</p>
              <ul className="mt-2 space-y-0.5 text-xs font-mono">
                {primaryExec.contactEmails.map((email) => (
                  <li key={email}>{email}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* PREVIEW */}
        <div>
          <p className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
            {t.preview}
          </p>
          <article className="card p-5 whitespace-pre-wrap text-sm font-mono leading-relaxed">
            {channel === "email" && filledSubject && (
              <p className="font-bold mb-3 pb-3 border-b border-[color:var(--color-border)]">
                {filledSubject}
              </p>
            )}
            {filledBody}
          </article>

          <div className="flex flex-wrap gap-2 mt-4">
            {channel === "email" && (
              <a href={mailto} className="btn btn-primary">
                ✉ {t.sendEmail}
              </a>
            )}
            {channel === "tweet" && (
              <>
                <a href={tweetUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
                  ✦ {t.sendTweet}
                </a>
                <a href={linkedinUrl} target="_blank" rel="noreferrer" className="btn btn-ghost">
                  in {t.sendLinkedIn}
                </a>
              </>
            )}
            <button type="button" onClick={copyToClipboard} className="btn btn-ghost">
              {copied ? t.copied : t.copy}
            </button>
            <Link
              href={`/${locale}/brands/${brand.slug}`}
              className="btn btn-ghost text-[color:var(--color-text-muted)]"
            >
              ← {locale === "fr" ? "Voir la fiche" : "Brand page"}
            </Link>
          </div>
        </div>
      </div>

      <style>{`
        .form-input {
          background: var(--color-surface);
          border: 1px solid var(--color-border);
          border-radius: 8px;
          padding: 0.55rem 0.7rem;
          width: 100%;
          font-size: 0.95rem;
          color: var(--color-text);
        }
        .form-input:focus {
          outline: none;
          border-color: var(--color-accent);
        }
      `}</style>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-1.5 block">
        {label}
      </span>
      {children}
    </label>
  );
}

function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}
