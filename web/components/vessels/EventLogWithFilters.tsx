"use client";

import { useState } from "react";
import { type VesselEvent } from "@/lib/krill-watch";
import { eventTone } from "@/lib/utils";
import { type Locale } from "@/lib/i18n";
import { getDict } from "@/lib/i18n";

type FilterKey = "ALL" | "ZONE_ENTERED" | "ZONE_LEFT" | "AIS_GAP" | "AIS_SEEN" | "SEVERITY_CHANGED";

function filterEvents(events: VesselEvent[], key: FilterKey): VesselEvent[] {
  if (key === "ALL") return events;
  if (key === "AIS_GAP") return events.filter((e) => e.event_type === "AIS_GAP_OPENED" || e.event_type === "AIS_GAP_CLOSED");
  return events.filter((e) => e.event_type === key);
}

function formatTs(ts: string): string {
  try {
    return new Date(ts).toLocaleString("en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      hour12: false,
    }) + " UTC";
  } catch {
    return ts;
  }
}

function eventTypeLabel(eventType: string, locale: Locale): string {
  const t = getDict(locale).vesselDetail.eventFilter;
  switch (eventType) {
    case "ZONE_ENTERED": return t.zoneEntered;
    case "ZONE_LEFT": return t.zoneLeft;
    case "AIS_GAP_OPENED":
    case "AIS_GAP_CLOSED": return t.aisGap;
    case "AIS_SEEN": return t.aisSeen;
    case "SEVERITY_CHANGED": return t.severityChanged;
    default: return eventType;
  }
}

export function EventLogWithFilters({
  events,
  locale,
}: {
  events: VesselEvent[];
  locale: Locale;
}) {
  const t = getDict(locale).vesselDetail;
  const [activeFilter, setActiveFilter] = useState<FilterKey>("ALL");

  const FILTERS: { key: FilterKey; label: string }[] = [
    { key: "ALL", label: t.eventFilter.all },
    { key: "ZONE_ENTERED", label: t.eventFilter.zoneEntered },
    { key: "ZONE_LEFT", label: t.eventFilter.zoneLeft },
    { key: "AIS_GAP", label: t.eventFilter.aisGap },
    { key: "AIS_SEEN", label: t.eventFilter.aisSeen },
    { key: "SEVERITY_CHANGED", label: t.eventFilter.severityChanged },
  ];

  // Only show filter chips for types that actually have events
  const presentTypes = new Set(events.map((e) => {
    if (e.event_type === "AIS_GAP_OPENED" || e.event_type === "AIS_GAP_CLOSED") return "AIS_GAP";
    return e.event_type as FilterKey;
  }));

  const visibleFilters = FILTERS.filter((f) => f.key === "ALL" || presentTypes.has(f.key));
  const filtered = filterEvents(events, activeFilter);

  const toneClasses = {
    danger: "border-[color:var(--color-danger)]/50 text-[color:var(--color-danger)] bg-[color:var(--color-danger)]/10",
    warn: "border-[color:var(--color-warn)]/50 text-[color:var(--color-warn)] bg-[color:var(--color-warn)]/10",
    good: "border-[color:var(--color-good)]/50 text-[color:var(--color-good)] bg-[color:var(--color-good)]/10",
    info: "border-[color:var(--color-info)]/50 text-[color:var(--color-info)] bg-[color:var(--color-info)]/10",
  };

  const chipFilterTone = {
    ALL: "info",
    ZONE_ENTERED: "danger",
    ZONE_LEFT: "good",
    AIS_GAP: "warn",
    AIS_SEEN: "info",
    SEVERITY_CHANGED: "warn",
  } as const;

  return (
    <div>
      {/* Filter chips */}
      {visibleFilters.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Filter events by type">
          {visibleFilters.map((f) => {
            const tone = chipFilterTone[f.key];
            const isActive = activeFilter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setActiveFilter(f.key)}
                className={`text-xs font-mono px-3 py-1 rounded-full border transition-colors ${
                  isActive
                    ? toneClasses[tone]
                    : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-text-muted)]"
                }`}
                aria-pressed={isActive}
              >
                {f.label}
                {isActive && f.key !== "ALL" && (
                  <span className="ml-1 opacity-70">({filtered.length})</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Event list */}
      {filtered.length === 0 ? (
        <p className="text-sm text-[color:var(--color-text-muted)] py-4">{t.noEvents}</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((ev) => {
            const tone = eventTone(ev.event_type);
            const dotColor = {
              danger: "var(--color-danger)",
              warn: "var(--color-warn)",
              good: "var(--color-good)",
              info: "var(--color-info)",
            }[tone];
            return (
              <li
                key={ev.id}
                className="flex gap-3 items-start py-2 border-b border-[color:var(--color-border)]/40 last:border-0"
              >
                <span
                  className="mt-1.5 flex-shrink-0 w-2 h-2 rounded-full"
                  style={{ background: dotColor }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-mono text-[color:var(--color-text-muted)]">
                    {formatTs(ev.ts)}
                  </p>
                  <p className="text-sm font-semibold mt-0.5">
                    {eventTypeLabel(ev.event_type, locale)}
                    {ev.zone_name && (
                      <span className="font-normal text-[color:var(--color-text-muted)]">
                        {" "}· {ev.zone_name}
                      </span>
                    )}
                  </p>
                  {ev.severity && (
                    <span
                      className={`inline-block mt-1 text-xs px-1.5 py-0.5 rounded font-mono ${toneClasses[tone]}`}
                    >
                      {ev.severity}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
