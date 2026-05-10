import { describe, expect, it } from "vitest";
import { cn, eventTone, slugify } from "@/lib/utils";

describe("cn", () => {
  it("joins truthy strings with a single space", () => {
    expect(cn("a", "b", "c")).toBe("a b c");
  });

  it("drops false, null, and undefined", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });

  it("returns an empty string when given no truthy classes", () => {
    expect(cn(false, null, undefined)).toBe("");
  });
});

describe("slugify", () => {
  it("lowercases and replaces whitespace with underscores", () => {
    expect(slugify("Antarctic Endurance")).toBe("antarctic_endurance");
  });

  it("strips characters outside [a-z0-9_]", () => {
    expect(slugify("Hua Xiang #9")).toBe("hua_xiang_9");
    expect(slugify("M/V Bandero")).toBe("mv_bandero");
  });

  it("collapses multiple whitespace runs into a single underscore", () => {
    expect(slugify("Foo   Bar   Baz")).toBe("foo_bar_baz");
  });
});

describe("eventTone", () => {
  it.each([
    ["ZONE_ENTERED", "danger"],
    ["SEVERITY_CHANGED", "warn"],
    ["AIS_GAP_OPENED", "warn"],
    ["ZONE_LEFT", "good"],
    ["AIS_GAP_CLOSED", "info"],
    ["AIS_SEEN", "info"],
  ] as const)("maps %s to %s", (eventType, expected) => {
    expect(eventTone(eventType)).toBe(expected);
  });

  it("returns 'info' for unknown event types as a safe default", () => {
    expect(eventTone("UNKNOWN_EVENT")).toBe("info");
    expect(eventTone("")).toBe("info");
  });
});
