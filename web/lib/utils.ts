import { BRANDS, type BrandStatus } from "@/data/brands";
import { EXECUTIVES, type Executive } from "@/data/executives";

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function flagEmoji(country: string): string {
  if (country.length !== 2) return "🏳️";
  const codePoints = country
    .toUpperCase()
    .split("")
    .map((c) => 0x1f1e6 + c.charCodeAt(0) - "A".charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

export function statusTone(status: BrandStatus): "danger" | "warn" | "good" | "info" {
  switch (status) {
    case "uses":
      return "danger";
    case "supplies":
      return "warn";
    case "free":
      return "good";
    case "dropped":
      return "info";
  }
}

export function executivesForBrand(brandSlug: string): Executive[] {
  const brand = BRANDS.find((b) => b.slug === brandSlug);
  if (!brand?.executiveIds) return [];
  return EXECUTIVES.filter((e) => brand.executiveIds!.includes(e.id));
}
