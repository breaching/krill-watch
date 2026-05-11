"use client";

import * as React from "react";
import type { ShareContext } from "@/lib/share-urls";
import { ShareMenu } from "./ShareMenu";

const STRINGS = {
  fr: { share: "Partager" },
  en: { share: "Share" },
} as const;

type Props = {
  context: ShareContext;
  locale: "fr" | "en";
  variant?: "primary" | "ghost";
  className?: string;
};

function useNativeShareSupported(): boolean {
  const [supported, setSupported] = React.useState(false);
  React.useEffect(() => {
    setSupported(
      typeof navigator !== "undefined" && typeof navigator.share === "function",
    );
  }, []);
  return supported;
}

export function ShareButton({
  context,
  locale,
  variant = "ghost",
  className = "",
}: Props) {
  const t = STRINGS[locale];
  const [open, setOpen] = React.useState(false);
  const supportsNativeShare = useNativeShareSupported();

  // Native share is preferred on mobile because it surfaces installed
  // apps (Signal, Telegram, native Twitter, etc.). Desktop fallback is
  // the popover menu.
  const onClick = async () => {
    if (supportsNativeShare && /Mobi|Android|iPhone|iPad/i.test(
      typeof navigator !== "undefined" ? navigator.userAgent : "",
    )) {
      try {
        await navigator.share({
          title: context.title,
          text: context.title,
          url: context.url,
        });
        return;
      } catch (err) {
        // User cancelled (AbortError) or permission denied - fall
        // through to the menu.
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }
    setOpen((v) => !v);
  };

  const baseClass =
    variant === "primary"
      ? "inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[color:var(--color-accent)] text-[#06080d] text-sm font-mono uppercase tracking-wider hover:bg-[color:var(--color-accent-soft)]"
      : "inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[color:var(--color-border)] text-sm font-mono uppercase tracking-wider hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]";

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onClick}
        className={baseClass}
      >
        <span aria-hidden>↗</span>
        {t.share}
      </button>
      {open && (
        <ShareMenu
          context={context}
          locale={locale}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default ShareButton;
