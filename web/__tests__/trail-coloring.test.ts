import { describe, expect, it } from "vitest";
import {
  EMPTY_EVENTS_FC,
  EMPTY_FC,
  positionsToEventMarkers,
  positionsToTrailGeoJSON,
} from "@/lib/trail-coloring";
import type { TrailEvent, TrailPosition } from "@/lib/trail-types";

function pos(
  ts: string,
  lon: number,
  lat: number,
  severity: TrailPosition["severity"] = "NORMAL",
  opts: { gap?: boolean } = {},
): TrailPosition {
  return {
    ts,
    lat,
    lon,
    sog: null,
    cog: null,
    severity,
    in_zones: [],
    ais_gap_open: Boolean(opts.gap),
  };
}

describe("positionsToTrailGeoJSON", () => {
  it("returns EMPTY_FC for an empty position list", () => {
    expect(positionsToTrailGeoJSON([])).toEqual(EMPTY_FC);
  });

  it("emits a single LineString plus current-point marker for a stable run", () => {
    const positions: TrailPosition[] = [
      pos("2026-05-01T00:00:00Z", 0, 0, "NORMAL"),
      pos("2026-05-01T01:00:00Z", 1, 1, "NORMAL"),
      pos("2026-05-01T02:00:00Z", 2, 2, "NORMAL"),
    ];
    const fc = positionsToTrailGeoJSON(positions);
    expect(fc.features).toHaveLength(2);

    const line = fc.features[0];
    expect(line.geometry.type).toBe("LineString");
    expect(line.geometry.type === "LineString" && line.geometry.coordinates)
      .toHaveLength(3);
    expect(line.properties).toMatchObject({
      severity: "NORMAL",
      pointCount: 3,
      startTs: "2026-05-01T00:00:00Z",
      endTs: "2026-05-01T02:00:00Z",
    });

    const head = fc.features[1];
    expect(head.geometry.type).toBe("Point");
    expect(head.properties).toMatchObject({ isCurrent: true, severity: "NORMAL" });
  });

  it("splits the trail into one segment per severity run with shared transition vertex", () => {
    const positions: TrailPosition[] = [
      pos("2026-05-01T00:00:00Z", 0, 0, "NORMAL"),
      pos("2026-05-01T01:00:00Z", 1, 1, "NORMAL"),
      pos("2026-05-01T02:00:00Z", 2, 2, "SUSPICIOUS"),
      pos("2026-05-01T03:00:00Z", 3, 3, "SUSPICIOUS"),
      pos("2026-05-01T04:00:00Z", 4, 4, "CRITICAL"),
      pos("2026-05-01T05:00:00Z", 5, 5, "CRITICAL"),
    ];
    const fc = positionsToTrailGeoJSON(positions);
    const lines = fc.features.filter((f) => f.geometry.type === "LineString");
    expect(lines).toHaveLength(3);
    expect(lines.map((f) => f.properties.severity)).toEqual([
      "NORMAL",
      "SUSPICIOUS",
      "CRITICAL",
    ]);
    // Transition vertices must be shared so the rendered polyline has no gaps.
    const normalEnd =
      lines[0].geometry.type === "LineString" &&
      lines[0].geometry.coordinates.at(-1);
    const suspiciousStart =
      lines[1].geometry.type === "LineString" &&
      lines[1].geometry.coordinates[0];
    expect(normalEnd).toEqual(suspiciousStart);
    const suspiciousEnd =
      lines[1].geometry.type === "LineString" &&
      lines[1].geometry.coordinates.at(-1);
    const criticalStart =
      lines[2].geometry.type === "LineString" &&
      lines[2].geometry.coordinates[0];
    expect(suspiciousEnd).toEqual(criticalStart);
  });

  it("breaks the polyline on ais_gap_open instead of drawing across a silence", () => {
    const positions: TrailPosition[] = [
      pos("2026-05-01T00:00:00Z", 0, 0),
      pos("2026-05-01T01:00:00Z", 1, 1),
      pos("2026-05-01T08:00:00Z", 2, 2, "NORMAL", { gap: true }),
      pos("2026-05-01T09:00:00Z", 3, 3),
    ];
    const fc = positionsToTrailGeoJSON(positions);
    const lines = fc.features.filter((f) => f.geometry.type === "LineString");
    expect(lines).toHaveLength(2);

    const firstCoords =
      lines[0].geometry.type === "LineString" && lines[0].geometry.coordinates;
    const secondCoords =
      lines[1].geometry.type === "LineString" && lines[1].geometry.coordinates;
    // No vertex is shared across the gap.
    expect(firstCoords).toEqual([
      [0, 0],
      [1, 1],
    ]);
    expect(secondCoords).toEqual([
      [2, 2],
      [3, 3],
    ]);
  });

  it("normalises unknown severities to UNKNOWN", () => {
    const positions: TrailPosition[] = [
      pos("2026-05-01T00:00:00Z", 0, 0, "garbage" as TrailPosition["severity"]),
      pos("2026-05-01T01:00:00Z", 1, 1, "garbage" as TrailPosition["severity"]),
    ];
    const fc = positionsToTrailGeoJSON(positions);
    const line = fc.features.find((f) => f.geometry.type === "LineString");
    expect(line?.properties.severity).toBe("UNKNOWN");
  });

  it("only adds the current-point marker when a position exists", () => {
    const positions: TrailPosition[] = [pos("2026-05-01T00:00:00Z", 0, 0)];
    const fc = positionsToTrailGeoJSON(positions);
    // A single point produces no LineString (need >= 2 vertices) but still
    // surfaces the head marker so the map can render the vessel.
    expect(fc.features.filter((f) => f.geometry.type === "LineString")).toHaveLength(0);
    expect(fc.features.filter((f) => f.geometry.type === "Point")).toHaveLength(1);
  });
});

describe("positionsToEventMarkers", () => {
  const positions: TrailPosition[] = [
    pos("2026-05-01T00:00:00Z", 0, 0),
    pos("2026-05-01T01:00:00Z", 1, 1),
    pos("2026-05-01T02:00:00Z", 2, 2),
  ];

  it("returns EMPTY_EVENTS_FC when either side is empty", () => {
    expect(positionsToEventMarkers([], positions)).toEqual(EMPTY_EVENTS_FC);
    expect(positionsToEventMarkers([], [])).toEqual(EMPTY_EVENTS_FC);
  });

  it("joins an event to its exact-timestamp position", () => {
    const events: TrailEvent[] = [
      { ts: "2026-05-01T01:00:00Z", type: "ZONE_ENTERED", zone: "48.1" },
    ];
    const fc = positionsToEventMarkers(events, positions);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.coordinates).toEqual([1, 1]);
    expect(fc.features[0].properties).toMatchObject({
      type: "ZONE_ENTERED",
      zone: "48.1",
      ts: "2026-05-01T01:00:00Z",
    });
  });

  it("snaps to the closest preceding position when the timestamp is off-grid", () => {
    const events: TrailEvent[] = [
      { ts: "2026-05-01T01:30:00Z", type: "SEVERITY_CHANGED", severity: "CRITICAL" },
    ];
    const fc = positionsToEventMarkers(events, positions);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.coordinates).toEqual([1, 1]);
  });

  it("snaps events earlier than the first position to that first position", () => {
    const events: TrailEvent[] = [
      { ts: "2025-12-31T23:00:00Z", type: "AIS_GAP_OPENED" },
    ];
    const fc = positionsToEventMarkers(events, positions);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry.coordinates).toEqual([0, 0]);
  });

  it("uses null defaults when an event omits severity / zone", () => {
    const events: TrailEvent[] = [
      { ts: "2026-05-01T02:00:00Z", type: "AIS_GAP_CLOSED" },
    ];
    const fc = positionsToEventMarkers(events, positions);
    expect(fc.features[0].properties).toMatchObject({
      type: "AIS_GAP_CLOSED",
      severity: null,
      zone: null,
    });
  });
});
