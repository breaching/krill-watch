import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_LIVE_STATE,
  DEFAULT_NASA_OPACITY,
  liveStateToUrl,
  readLiveState,
  writeLiveState,
  type LiveState,
} from "@/lib/live-url-state";

describe("readLiveState", () => {
  it("returns the default state for an empty URLSearchParams", () => {
    const out = readLiveState(new URLSearchParams());
    expect(out).toEqual(DEFAULT_LIVE_STATE);
  });

  it("captures selected vessel, search text, and bucket", () => {
    const out = readLiveState(
      new URLSearchParams("v=antarctic_endurance&q=endurance&bucket=at-risk"),
    );
    expect(out.selectedSlug).toBe("antarctic_endurance");
    expect(out.filter.text).toBe("endurance");
    expect(out.filter.bucket).toBe("at-risk");
  });

  it("falls back to bucket=all when given an unknown bucket", () => {
    const out = readLiveState(new URLSearchParams("bucket=garbage"));
    expect(out.filter.bucket).toBe("all");
  });

  it("treats whitespace-only v as no selection", () => {
    const out = readLiveState(new URLSearchParams("v=%20%20%20"));
    expect(out.selectedSlug).toBeNull();
  });

  it("parses comma-separated layer keys and ignores unknown ones", () => {
    const out = readLiveState(new URLSearchParams("layers=tracks24h,labels,bogus"));
    expect(out.layers.tracks24h).toBe(true);
    expect(out.layers.labels).toBe(true);
    expect(out.layers.firms).toBe(false);
    expect(out.layers.graticule).toBe(false);
  });

  it("clamps nasaO to [0..1] and falls back to default for non-numeric input", () => {
    expect(readLiveState(new URLSearchParams("nasaO=0.42")).nasaOpacity).toBe(0.42);
    expect(readLiveState(new URLSearchParams("nasaO=99")).nasaOpacity).toBe(1);
    expect(readLiveState(new URLSearchParams("nasaO=-5")).nasaOpacity).toBe(0);
    expect(readLiveState(new URLSearchParams("nasaO=junk")).nasaOpacity).toBe(
      DEFAULT_NASA_OPACITY,
    );
  });
});

describe("writeLiveState", () => {
  it("emits no params when state matches the default", () => {
    expect(writeLiveState(DEFAULT_LIVE_STATE).toString()).toBe("");
  });

  it("only persists non-default fields", () => {
    const state: LiveState = {
      selectedSlug: "saga_sea",
      filter: { text: "saga", bucket: "live" },
      layers: { ...DEFAULT_LAYER_VISIBILITY },
      nasaOpacity: DEFAULT_NASA_OPACITY,
    };
    const out = writeLiveState(state);
    expect(out.get("v")).toBe("saga_sea");
    expect(out.get("q")).toBe("saga");
    expect(out.get("bucket")).toBe("live");
    expect(out.has("layers")).toBe(false);
    expect(out.has("nasaO")).toBe(false);
  });

  it("only persists nasaO when NASA layer is on AND value is off-default", () => {
    const offDefaultButLayerOff: LiveState = {
      ...DEFAULT_LIVE_STATE,
      nasaOpacity: 0.95,
    };
    expect(writeLiveState(offDefaultButLayerOff).has("nasaO")).toBe(false);

    const layerOnDefaultOpacity: LiveState = {
      ...DEFAULT_LIVE_STATE,
      layers: { ...DEFAULT_LAYER_VISIBILITY, nasa: true },
      nasaOpacity: DEFAULT_NASA_OPACITY,
    };
    const a = writeLiveState(layerOnDefaultOpacity);
    expect(a.has("nasaO")).toBe(false);
    expect(a.get("layers")).toBeTruthy();

    const layerOnOffDefault: LiveState = {
      ...DEFAULT_LIVE_STATE,
      layers: { ...DEFAULT_LAYER_VISIBILITY, nasa: true },
      nasaOpacity: 0.95,
    };
    const b = writeLiveState(layerOnOffDefault);
    expect(b.get("nasaO")).toBe("0.95");
  });
});

describe("readLiveState ↔ writeLiveState round-trip", () => {
  it("preserves a non-trivial state across serialise/parse", () => {
    const state: LiveState = {
      selectedSlug: "long_fa",
      filter: { text: "long fa", bucket: "in-mpa" },
      layers: { ...DEFAULT_LAYER_VISIBILITY, tracks24h: true, nasa: true },
      nasaOpacity: 0.42,
    };
    const params = writeLiveState(state);
    const back = readLiveState(new URLSearchParams(params.toString()));
    expect(back.selectedSlug).toBe(state.selectedSlug);
    expect(back.filter).toEqual(state.filter);
    expect(back.layers).toEqual(state.layers);
    expect(back.nasaOpacity).toBe(state.nasaOpacity);
  });
});

describe("liveStateToUrl", () => {
  it("returns the bare pathname when state is the default", () => {
    expect(liveStateToUrl("/en/live", DEFAULT_LIVE_STATE)).toBe("/en/live");
  });

  it("appends ?<query> for a non-default state", () => {
    const url = liveStateToUrl("/en/live", {
      ...DEFAULT_LIVE_STATE,
      selectedSlug: "saga_sea",
    });
    expect(url).toBe("/en/live?v=saga_sea");
  });
});
