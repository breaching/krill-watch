"use client";

import * as React from "react";
import {
  blueskyIntent,
  linkedInIntent,
  mastodonIntent,
  ogImageUrl,
  tweetIntent,
  type ShareContext,
} from "@/lib/share-urls";

const STRINGS = {
  fr: {
    title: "Partager",
    tweet: "Partager sur X (Twitter)",
    bluesky: "Partager sur Bluesky",
    mastodon: "Partager sur Mastodon",
    linkedin: "Partager sur LinkedIn",
    copy: "Copier le lien",
    copied: "Lien copié",
    download: "Télécharger l'image",
    close: "Fermer",
    mastodonPrompt: "Adresse de votre instance Mastodon (ex: mastodon.social)",
  },
  en: {
    title: "Share",
    tweet: "Share on X (Twitter)",
    bluesky: "Share on Bluesky",
    mastodon: "Share on Mastodon",
    linkedin: "Share on LinkedIn",
    copy: "Copy link",
    copied: "Link copied",
    download: "Download image",
    close: "Close",
    mastodonPrompt: "Your Mastodon instance domain (e.g. mastodon.social)",
  },
} as const;

type Props = {
  context: ShareContext;
  locale: "fr" | "en";
  onClose: () => void;
};

const MASTODON_INSTANCE_KEY = "krill-watch:mastodon-instance";

function externalLink(url: string) {
  // Tab-safe window open. We use `window.open(...,"_blank","noopener")`
  // so the share target can't navigate the parent (rel-noopener equiv).
  if (typeof window === "undefined") return;
  window.open(url, "_blank", "noopener,noreferrer");
}

export function ShareMenu({ context, locale, onClose }: Props) {
  const t = STRINGS[locale];
  const [copied, setCopied] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const itemsRef = React.useRef<Array<HTMLButtonElement | HTMLAnchorElement | null>>([]);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  // Keyboard nav: ↑↓ rotate focus; Esc closes.
  const moveFocus = React.useCallback(
    (delta: number) => {
      const items = itemsRef.current.filter(Boolean) as HTMLElement[];
      if (items.length === 0) return;
      const next = (activeIndex + delta + items.length) % items.length;
      setActiveIndex(next);
      items[next]?.focus();
    },
    [activeIndex],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveFocus(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveFocus(-1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moveFocus, onClose]);

  // Close on click outside.
  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  // Focus the first item on mount so keyboard users land inside the menu.
  React.useEffect(() => {
    itemsRef.current[0]?.focus();
  }, []);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(context.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback: a hidden input + execCommand. Old but reliable on
      // browsers that block clipboard write without a user gesture.
      const ta = document.createElement("textarea");
      ta.value = context.url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const onMastodon = () => {
    let instance = "";
    if (typeof window !== "undefined") {
      instance = localStorage.getItem(MASTODON_INSTANCE_KEY) || "";
    }
    if (!instance) {
      const entered = window.prompt(t.mastodonPrompt, "mastodon.social");
      if (!entered) return;
      instance = entered.trim().replace(/^https?:\/\//, "");
      try {
        localStorage.setItem(MASTODON_INSTANCE_KEY, instance);
      } catch {
        // private mode, ignore
      }
    }
    externalLink(mastodonIntent(context, `https://${instance}`));
    onClose();
  };

  const items: Array<{
    key: string;
    label: string;
    icon: string;
    href?: string;
    onClick?: () => void;
  }> = [
    { key: "tweet", label: t.tweet, icon: "𝕏", href: tweetIntent(context) },
    { key: "bluesky", label: t.bluesky, icon: "🦋", href: blueskyIntent(context) },
    { key: "mastodon", label: t.mastodon, icon: "🐘", onClick: onMastodon },
    { key: "linkedin", label: t.linkedin, icon: "in", href: linkedInIntent(context) },
    {
      key: "download",
      label: t.download,
      icon: "🖼",
      href: ogImageUrl(context),
    },
    {
      key: "copy",
      label: copied ? t.copied : t.copy,
      icon: copied ? "✓" : "📋",
      onClick: onCopy,
    },
  ];

  return (
    <div
      ref={containerRef}
      role="menu"
      aria-label={t.title}
      className="absolute right-0 mt-2 w-72 rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-2)] shadow-2xl overflow-hidden z-50"
    >
      <div className="px-4 py-2 text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] border-b border-[color:var(--color-border)]">
        {t.title}
      </div>
      <ul className="py-1">
        {items.map((item, idx) => {
          const baseClass =
            "flex items-center gap-3 w-full px-4 py-2.5 text-sm hover:bg-[color:var(--color-surface)] focus:bg-[color:var(--color-surface)] focus:outline-none";
          const inner = (
            <>
              <span aria-hidden className="w-6 text-center text-base">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </>
          );
          if (item.href) {
            return (
              <li key={item.key} role="none">
                <a
                  ref={(el) => {
                    itemsRef.current[idx] = el;
                  }}
                  role="menuitem"
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={item.key === "download" ? `${context.slug}.png` : undefined}
                  className={baseClass}
                  onClick={() => {
                    // Close after action so the user lands back on the
                    // page they shared from.
                    if (item.key !== "download") onClose();
                  }}
                >
                  {inner}
                </a>
              </li>
            );
          }
          return (
            <li key={item.key} role="none">
              <button
                type="button"
                ref={(el) => {
                  itemsRef.current[idx] = el;
                }}
                role="menuitem"
                onClick={item.onClick}
                className={`${baseClass} text-left`}
              >
                {inner}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default ShareMenu;
