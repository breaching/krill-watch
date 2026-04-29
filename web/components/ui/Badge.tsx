import * as React from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "danger" | "warn" | "good" | "info" | "cpwf";
type Size = "sm" | "md";

type BadgeProps = {
  tone?: Tone;
  size?: Size;
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLSpanElement>;

const SIZE_CLASS: Record<Size, string> = {
  sm: "text-[0.7rem] px-2 py-0.5",
  md: "text-xs px-2.5 py-1",
};

function toneVar(tone: Tone): string | null {
  if (tone === "neutral") return null;
  return `var(--color-${tone})`;
}

export function Badge({
  tone = "neutral",
  size = "sm",
  className,
  style,
  children,
  ...rest
}: BadgeProps) {
  const tv = toneVar(tone);
  const computedStyle: React.CSSProperties = tv
    ? {
        color: tv,
        background: `color-mix(in srgb, ${tv} 12%, transparent)`,
        borderColor: `color-mix(in srgb, ${tv} 40%, transparent)`,
        ...style,
      }
    : {
        color: "var(--color-text-muted)",
        background: "transparent",
        borderColor: "var(--color-border)",
        ...style,
      };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold uppercase tracking-wide whitespace-nowrap",
        SIZE_CLASS[size],
        className,
      )}
      style={computedStyle}
      {...rest}
    >
      {children}
    </span>
  );
}

export default Badge;
