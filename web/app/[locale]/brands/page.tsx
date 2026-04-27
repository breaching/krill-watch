import { notFound } from "next/navigation";
import { BRANDS } from "@/data/brands";
import { BrandCard } from "@/components/BrandCard";
import { getDict, isLocale, type Locale } from "@/lib/i18n";
import { BrandFilters } from "./BrandFilters";

export default async function BrandsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);

  const sp = await searchParams;
  const status = sp.status ?? "all";
  const q = (sp.q ?? "").toLowerCase().trim();

  let visible = BRANDS;
  if (status !== "all") visible = visible.filter((b) => b.status === status);
  if (q) {
    visible = visible.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.parent ?? "").toLowerCase().includes(q) ||
        b.summary.en.toLowerCase().includes(q) ||
        b.summary.fr.toLowerCase().includes(q),
    );
  }

  // Sort: uses → supplies → dropped → free
  const order: Record<string, number> = { uses: 0, supplies: 1, dropped: 2, free: 3 };
  visible = [...visible].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <section className="px-5 py-16 max-w-6xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold mb-3">{t.brands.title}</h1>
      <p className="text-[color:var(--color-text-muted)] max-w-3xl mb-8">{t.brands.lead}</p>
      <BrandFilters locale={typed} status={status} q={q} />
      <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mt-6 mb-4">
        {visible.length} / {BRANDS.length}
      </p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((brand) => (
          <BrandCard key={brand.slug} brand={brand} locale={typed} />
        ))}
      </div>
    </section>
  );
}
