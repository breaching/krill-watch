import { type Dict } from "@/lib/i18n";
import { type VesselEvent } from "@/lib/krill-watch";

const EVENT_TONE: Record<string, { color: string; label: keyof Dict["vesselDetail"]["eventTypes"] }> = {
  enter_mpa: { color: "var(--color-danger)", label: "enter_mpa" },
  leave_mpa: { color: "var(--color-info)", label: "leave_mpa" },
  enter_buffer: { color: "var(--color-warn)", label: "enter_buffer" },
  enter_subarea: { color: "var(--color-info)", label: "enter_subarea" },
  ais_gap: { color: "var(--color-warn)", label: "ais_gap" },
  severity_change: { color: "var(--color-danger)", label: "severity_change" },
  encounter: { color: "#a855f7", label: "encounter" },
};

export function eventTone(eventType: string): { color: string; labelKey: keyof Dict["vesselDetail"]["eventTypes"] } {
  const hit = EVENT_TONE[eventType];
  if (hit) return { color: hit.color, labelKey: hit.label };
  return { color: "var(--color-text-muted)", labelKey: "generic" };
}

export function EventBadge({
  event,
  labels,
}: {
  event: VesselEvent;
  labels: Dict["vesselDetail"];
}) {
  const tone = eventTone(event.event_type);
  const label = labels.eventTypes[tone.labelKey];
  const ts = event.ts ? new Date(event.ts) : null;
  const tsStr = ts
    ? ts.toISOString().replace("T", " ").slice(0, 16) + " UTC"
    : "—";
  return (
    <li className="card p-3 flex items-start gap-3">
      <span
        className="inline-block w-2 h-2 mt-2 rounded-full shrink-0"
        style={{ background: tone.color }}
        aria-hidden
      />
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <p className="font-bold text-sm">{label}</p>
          {event.zone_name && (
            <span className="text-xs text-[color:var(--color-text-muted)]">{event.zone_name}</span>
          )}
          {event.severity && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] border border-[color:var(--color-border)] rounded px-1.5">
              {event.severity}
            </span>
          )}
        </div>
        <p className="text-xs font-mono text-[color:var(--color-text-muted)] mt-0.5">{tsStr}</p>
      </div>
    </li>
  );
}
