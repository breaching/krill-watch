import { describe, expect, it } from "vitest";
import {
  RANGE_ORDER,
  RANGE_TO_DAYS,
  SPEEDS,
  clampToRange,
  rangeBoundaries,
  ratioToTimestamp,
  shiftMinutes,
  timestampToRatio,
} from "@/lib/timeline-state";

const NOW = new Date("2026-05-11T12:00:00.000Z");

describe("rangeBoundaries", () => {
  it("returns a window ending at `now` for each range", () => {
    for (const range of RANGE_ORDER) {
      const { from, to } = rangeBoundaries(range, NOW);
      expect(to).toBe(NOW.toISOString());
      const expectedFrom = new Date(
        NOW.getTime() - RANGE_TO_DAYS[range] * 24 * 3600 * 1000,
      ).toISOString();
      expect(from).toBe(expectedFrom);
    }
  });

  it("uses the actual current time by default", () => {
    const { to } = rangeBoundaries("24h");
    const drift = Math.abs(Date.parse(to) - Date.now());
    expect(drift).toBeLessThan(1000);
  });
});

describe("clampToRange", () => {
  it("returns the timestamp unchanged when already inside the window", () => {
    const ts = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    expect(clampToRange(ts, "24h", NOW)).toBe(ts);
  });

  it("clamps to `from` when the timestamp is older than the window", () => {
    const ts = new Date(NOW.getTime() - 30 * 24 * 3600 * 1000).toISOString();
    const { from } = rangeBoundaries("24h", NOW);
    expect(clampToRange(ts, "24h", NOW)).toBe(from);
  });

  it("clamps to `to` when the timestamp is in the future", () => {
    const ts = new Date(NOW.getTime() + 60 * 60 * 1000).toISOString();
    expect(clampToRange(ts, "7d", NOW)).toBe(NOW.toISOString());
  });
});

describe("timestampToRatio / ratioToTimestamp", () => {
  const from = new Date("2026-05-04T12:00:00.000Z").toISOString();
  const to = new Date("2026-05-11T12:00:00.000Z").toISOString();

  it("ratio is 0 at `from`, 1 at `to`, 0.5 at the midpoint", () => {
    expect(timestampToRatio(from, from, to)).toBe(0);
    expect(timestampToRatio(to, from, to)).toBe(1);
    const mid = new Date(
      (Date.parse(from) + Date.parse(to)) / 2,
    ).toISOString();
    expect(timestampToRatio(mid, from, to)).toBeCloseTo(0.5, 5);
  });

  it("clamps ratios to [0, 1] when ts is outside the window", () => {
    const before = new Date(Date.parse(from) - 24 * 3600 * 1000).toISOString();
    const after = new Date(Date.parse(to) + 24 * 3600 * 1000).toISOString();
    expect(timestampToRatio(before, from, to)).toBe(0);
    expect(timestampToRatio(after, from, to)).toBe(1);
  });

  it("returns 0 when the inputs are unparseable or inverted", () => {
    expect(timestampToRatio("not-a-date", from, to)).toBe(0);
    expect(timestampToRatio(from, to, from)).toBe(0);
  });

  it("ratioToTimestamp is the inverse of timestampToRatio", () => {
    for (const r of [0, 0.25, 0.5, 0.75, 1]) {
      const ts = ratioToTimestamp(r, from, to);
      expect(timestampToRatio(ts, from, to)).toBeCloseTo(r, 5);
    }
  });

  it("ratioToTimestamp clamps the ratio and falls back to `from` on bad inputs", () => {
    expect(ratioToTimestamp(-0.5, from, to)).toBe(from);
    expect(ratioToTimestamp(1.5, from, to)).toBe(to);
    expect(ratioToTimestamp(0.5, "not-a-date", to)).toBe("not-a-date");
  });
});

describe("shiftMinutes", () => {
  it("shifts forward when minutes > 0", () => {
    const ts = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    const next = shiftMinutes(ts, 30, "24h", NOW);
    expect(Date.parse(next) - Date.parse(ts)).toBe(30 * 60_000);
  });

  it("shifts backward when minutes < 0", () => {
    const ts = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    const next = shiftMinutes(ts, -15, "24h", NOW);
    expect(Date.parse(next) - Date.parse(ts)).toBe(-15 * 60_000);
  });

  it("clamps to the range when the shift would walk past `from` or `to`", () => {
    const earlyTs = new Date(NOW.getTime() - 23 * 60 * 60 * 1000).toISOString();
    const beyond = shiftMinutes(earlyTs, -120, "24h", NOW);
    const { from } = rangeBoundaries("24h", NOW);
    expect(beyond).toBe(from);

    const recentTs = new Date(NOW.getTime() - 5 * 60 * 1000).toISOString();
    const future = shiftMinutes(recentTs, 60, "24h", NOW);
    expect(future).toBe(NOW.toISOString());
  });

  it("returns the input unchanged when it is unparseable", () => {
    expect(shiftMinutes("not-a-date", 10, "24h", NOW)).toBe("not-a-date");
  });
});

describe("module constants", () => {
  it("exports the four ranges in growing order", () => {
    expect(RANGE_ORDER).toEqual(["24h", "7d", "30d", "90d"]);
    expect(RANGE_TO_DAYS).toEqual({ "24h": 1, "7d": 7, "30d": 30, "90d": 90 });
  });

  it("exports the four playback speeds", () => {
    expect(SPEEDS).toEqual([1, 10, 100, 1000]);
  });
});
