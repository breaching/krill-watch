import Link from "next/link";
import { type Locale, getDict } from "@/lib/i18n";
import { VESSELS } from "@/data/vessels";

// Mission tiles collapse the data-model split (krill / whaling / iuu_fishing)
// into the four CPWF campaigns shown in the README. iuu_fishing covers both
// Galápagos and West Africa; we partition by name prefix until the data model
// gains a per-sub-campaign tag.
const GALAPAGOS_NAMES = ["Fu Yuan Yu Leng 999", "Long Da 001", "Hai Feng 718"];
const WEST_AFRICA_NAMES = ["Lurong Yuanyu 956", "Lurong Yuanyu 988", "Saltic Atlas"];

type TileKey = "krill" | "whaling" | "iuuGalapagos" | "iuuWestAfrica";

function countFor(key: TileKey): number {
  if (key === "krill") {
    // Exclude friendly CPWF vessel from the count — it's not an industrial target.
    return VESSELS.filter(
      (v) => v.mission === "krill" && v.flag !== "CPWF",
    ).length;
  }
  if (key === "whaling") return VESSELS.filter((v) => v.mission === "whaling").length;
  if (key === "iuuGalapagos") {
    return VESSELS.filter(
      (v) => v.mission === "iuu_fishing" && GALAPAGOS_NAMES.includes(v.name),
    ).length;
  }
  return VESSELS.filter(
    (v) => v.mission === "iuu_fishing" && WEST_AFRICA_NAMES.includes(v.name),
  ).length;
}

// Campaign slug for the new /campagnes/<slug> hubs (P2-T05/T06).
function campaignHrefFor(locale: Locale, key: TileKey): string {
  const slug =
    key === "krill"
      ? "krill"
      : key === "whaling"
        ? "whaling"
        : key === "iuuGalapagos"
          ? "galapagos"
          : "west-africa";
  return `/${locale}/campagnes/${slug}`;
}

function toneFor(key: TileKey): string {
  if (key === "whaling") return "var(--color-danger)";
  if (key === "iuuGalapagos" || key === "iuuWestAfrica") return "var(--color-warn)";
  return "var(--color-accent)";
}

const ORDER: TileKey[] = ["krill", "whaling", "iuuGalapagos", "iuuWestAfrica"];

export function MissionStrip({ locale }: { locale: Locale }) {
  const t = getDict(locale).home;
  return (
    <section className="px-5 py-16 max-w-6xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold">{t.missionsHeading}</h2>
      <p className="text-[color:var(--color-text-muted)] max-w-3xl mt-3 mb-8">
        {t.missionsLead}
      </p>
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {ORDER.map((key) => {
          const tile = t.missions[key];
          const count = countFor(key);
          const tone = toneFor(key);
          return (
            <li key={key}>
              <Link
                href={campaignHrefFor(locale, key)}
                className="card p-5 block h-full transition-all hover:scale-[1.01]"
                style={{
                  borderColor: `color-mix(in srgb, ${tone} 25%, var(--color-border))`,
                }}
              >
                <div
                  className="text-xs font-mono uppercase tracking-wider mb-2"
                  style={{ color: tone }}
                >
                  {tile.title}
                </div>
                <p className="text-[0.95rem] leading-relaxed text-[color:var(--color-text)]">
                  {tile.blurb}
                </p>
                <div className="mt-4 flex items-baseline justify-between text-xs text-[color:var(--color-text-muted)]">
                  <span className="font-mono uppercase tracking-wider">
                    {t.missionsCount.replace("{count}", String(count))}
                  </span>
                  <span style={{ color: tone }}>{t.missionsLink}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
