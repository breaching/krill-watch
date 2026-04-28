import { type Locale, getDict } from "@/lib/i18n";
import type { VesselMission } from "@/data/vessels";

type Props = {
  mission: VesselMission;
  locale: Locale;
  size?: "sm" | "md";
};

// Visual coding:
//   krill        → orange accent (CPWF flagship campaign)
//   whaling      → red danger    (ongoing illegal kills)
//   iuu_fishing  → amber warn    (broad coverage: Galápagos + West Africa)
function tone(m: VesselMission): string {
  if (m === "whaling") return "var(--color-danger)";
  if (m === "iuu_fishing") return "var(--color-warn)";
  return "var(--color-accent)";
}

function label(m: VesselMission, t: ReturnType<typeof getDict>["vessels"]): string {
  if (m === "whaling") return t.missionWhaling;
  if (m === "iuu_fishing") return t.missionIuuFishing;
  return t.missionKrill;
}

export function MissionBadge({ mission, locale, size = "sm" }: Props) {
  const dict = getDict(locale).vessels;
  const color = tone(mission);
  const sizing = size === "md" ? "text-xs px-2.5 py-1" : "text-[0.65rem] px-2 py-0.5";
  return (
    <span
      className={`inline-flex items-center font-mono uppercase tracking-wider rounded-full whitespace-nowrap ${sizing}`}
      style={{
        color,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`,
      }}
    >
      {label(mission, dict)}
    </span>
  );
}
