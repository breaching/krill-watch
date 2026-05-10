import { describe, expect, it } from "vitest";
import { buildHeadline, type HeadlineInput } from "@/lib/headline-builder";

function makeInput(overrides: Partial<HeadlineInput> = {}): HeadlineInput {
  return {
    vesselsBySeverity: {},
    hottestZone: null,
    totalCritical: 0,
    totalSuspicious: 0,
    totalTracked: 0,
    ...overrides,
  };
}

describe("buildHeadline — CRITICAL branch (vessels inside a hot zone)", () => {
  it("renders the FR active-zone headline with plural noun for >1 vessels", () => {
    const out = buildHeadline(
      makeInput({
        totalCritical: 3,
        hottestZone: { code: "48.1", vesselCount: 3 },
      }),
      "fr",
    );
    expect(out.tag).toBe("MAINTENANT · CCAMLR 48.1");
    expect(out.main).toBe("3 chalutiers industriels");
    expect(out.mainAccent).toBe("en zone protégée antarctique.");
  });

  it("renders the EN active-zone headline with singular noun for 1 vessel", () => {
    const out = buildHeadline(
      makeInput({
        totalCritical: 1,
        hottestZone: { code: "48.1", vesselCount: 1 },
      }),
      "en",
    );
    expect(out.tag).toBe("RIGHT NOW · CCAMLR 48.1");
    expect(out.main).toBe("1 industrial trawler");
    expect(out.mainAccent).toBe("inside protected Antarctic waters.");
  });

  it("falls through past the CRITICAL branch when hottestZone is null", () => {
    const out = buildHeadline(
      makeInput({ totalCritical: 5, totalSuspicious: 2, hottestZone: null }),
      "en",
    );
    expect(out.tag).toBe("THIS WEEK");
    expect(out.main).toBe("2 vessels");
  });
});

describe("buildHeadline — SUSPICIOUS branch", () => {
  it("renders the FR suspicious headline with singular noun", () => {
    const out = buildHeadline(makeInput({ totalSuspicious: 1 }), "fr");
    expect(out.tag).toBe("CETTE SEMAINE");
    expect(out.main).toBe("1 navire");
    expect(out.mainAccent).toBe("avec un comportement suspect en zone CCAMLR.");
  });

  it("renders the EN suspicious headline with plural noun", () => {
    const out = buildHeadline(makeInput({ totalSuspicious: 4 }), "en");
    expect(out.tag).toBe("THIS WEEK");
    expect(out.main).toBe("4 vessels");
    expect(out.mainAccent).toBe("exhibiting suspicious behaviour in CCAMLR waters.");
  });
});

describe("buildHeadline — fallback (continuous-watch) branch", () => {
  it("renders the FR continuous-watch headline with plural noun", () => {
    const out = buildHeadline(makeInput({ totalTracked: 23 }), "fr");
    expect(out.tag).toBe("VEILLE CONTINUE");
    expect(out.main).toBe("23 navires industriels suivis");
    expect(out.mainAccent).toBe("en zones marines protégées.");
  });

  it("renders the EN continuous-watch headline with singular noun for 1", () => {
    const out = buildHeadline(makeInput({ totalTracked: 1 }), "en");
    expect(out.tag).toBe("CONTINUOUS WATCH");
    expect(out.main).toBe("1 industrial vessel tracked");
    expect(out.mainAccent).toBe("across marine protected areas.");
  });

  it("renders the fallback headline with 0 tracked vessels (zero-data state)", () => {
    const out = buildHeadline(makeInput({ totalTracked: 0 }), "en");
    expect(out.tag).toBe("CONTINUOUS WATCH");
    expect(out.main).toBe("0 industrial vessels tracked");
  });
});
