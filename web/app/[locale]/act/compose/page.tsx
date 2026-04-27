import { notFound } from "next/navigation";
import { BRANDS, BRANDS_BY_SLUG } from "@/data/brands";
import { EXECUTIVES } from "@/data/executives";
import { TEMPLATES } from "@/data/messages";
import { isLocale, type Locale } from "@/lib/i18n";
import { Composer } from "./Composer";

export default async function ComposePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ brand?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const sp = await searchParams;
  const initialBrand = sp.brand && BRANDS_BY_SLUG[sp.brand] ? sp.brand : BRANDS[0].slug;

  const targetable = BRANDS.filter(
    (b) => b.status === "uses" || b.status === "supplies",
  );

  return (
    <Composer
      locale={typed}
      brands={targetable}
      executives={EXECUTIVES}
      templates={TEMPLATES}
      initialBrandSlug={initialBrand}
    />
  );
}
