"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  ariaLabel?: string;
  clearLabel?: string;
  debounceMs?: number;
  className?: string;
};

export function FleetSearchBar({
  value,
  onChange,
  placeholder,
  ariaLabel,
  clearLabel,
  debounceMs = 200,
  className,
}: Props) {
  const [local, setLocal] = React.useState(value);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setLocal(value);
  }, [value]);

  React.useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const fire = (next: string) => {
    setLocal(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), debounceMs);
  };

  return (
    <label
      className={cn(
        "relative block",
        className,
      )}
    >
      <span className="sr-only">{ariaLabel ?? placeholder}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[color:var(--color-text-muted)] pointer-events-none"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="9" cy="9" r="6" />
        <line x1="13.5" y1="13.5" x2="17" y2="17" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={local}
        onChange={(e) => fire(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn(
          "w-full pl-8 pr-2 py-2 text-sm rounded-md",
          "bg-[color:var(--color-bg)] border border-[color:var(--color-border)]",
          "text-[color:var(--color-text)] placeholder:text-[color:var(--color-text-muted)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]",
          "focus-visible:border-transparent",
        )}
      />
      {local ? (
        <button
          type="button"
          aria-label={clearLabel ?? "Clear search"}
          onClick={() => {
            setLocal("");
            if (timer.current) clearTimeout(timer.current);
            onChange("");
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] text-xs px-1"
        >
          ×
        </button>
      ) : null}
    </label>
  );
}

export default FleetSearchBar;
