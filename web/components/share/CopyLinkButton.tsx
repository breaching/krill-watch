"use client";

import * as React from "react";

const STRINGS = {
  fr: { copy: "Copier le lien", copied: "Lien copié !" },
  en: { copy: "Copy link", copied: "Link copied!" },
} as const;

type Props = {
  url: string;
  locale: "fr" | "en";
  className?: string;
};

export function CopyLinkButton({ url, locale, className = "" }: Props) {
  const t = STRINGS[locale];
  const [copied, setCopied] = React.useState(false);

  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-live="polite"
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[color:var(--color-border)] text-xs font-mono uppercase tracking-wider hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)] ${className}`}
    >
      <span aria-hidden>{copied ? "✓" : "📋"}</span>
      {copied ? t.copied : t.copy}
    </button>
  );
}

export default CopyLinkButton;
