// Design system tokens (P1-T01).
// CSS variables are the source of truth (declared in web/app/globals.css `@theme`).
// This module exposes them for JS consumers (e.g. MapLibre paint specs that need
// the value at runtime, not a class).

export const colors = {
  bg: "var(--color-bg)",
  surface: "var(--color-surface)",
  border: "var(--color-border)",
  text: "var(--color-text)",
  textMuted: "var(--color-text-muted)",
  accent: "var(--color-accent)",
  danger: "var(--color-danger)",
  warn: "var(--color-warn)",
  good: "var(--color-good)",
  info: "var(--color-info)",
  cpwf: "var(--color-cpwf)",
} as const;

export type ColorToken = keyof typeof colors;

// Concrete hex values for places that can't resolve CSS variables (canvas paints,
// MapLibre layout, image generation). Mirrors globals.css and the krill-watch palette.
export const severityHex = {
  CRITICAL: "#ff3b6b",
  SUSPICIOUS: "#f5b042",
  WATCH: "#c084fc",
  CPWF: "#00d1ff",
  NORMAL: "#2ee5a0",
  UNKNOWN: "#6b7a8c",
} as const;

export type SeverityKey = keyof typeof severityHex;

export const radius = { sm: 4, md: 6, lg: 12, full: 9999 } as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
} as const;
