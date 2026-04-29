"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

type IconButtonProps = {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  "aria-label": string;
  children: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label">;

const VARIANT_CLASS: Record<Variant, string> = {
  primary:
    "bg-[color:var(--color-accent)] text-[#06080d] border border-transparent hover:bg-[color:var(--color-accent-soft)]",
  ghost:
    "bg-transparent text-[color:var(--color-text)] border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)]",
  danger:
    "bg-[color:var(--color-danger)] text-white border border-transparent hover:opacity-90",
};

const SIZE_CLASS: Record<Size, string> = {
  sm: "h-8 w-8 rounded-md text-sm",
  md: "h-10 w-10 rounded-lg text-base",
  lg: "h-12 w-12 rounded-lg text-lg",
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      variant = "ghost",
      size = "md",
      loading = false,
      className,
      children,
      disabled,
      type,
      ...rest
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type ?? "button"}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex items-center justify-center transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          SIZE_CLASS[size],
          VARIANT_CLASS[variant],
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    );
  },
);

export default IconButton;
