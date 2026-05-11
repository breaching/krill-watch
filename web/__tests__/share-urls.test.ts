import { describe, expect, it } from "vitest";
import {
  blueskyIntent,
  buildShareTitle,
  defaultHashtags,
  linkedInIntent,
  mastodonIntent,
  ogImageUrl,
  tweetIntent,
  type ShareContext,
} from "@/lib/share-urls";

const VESSEL_CTX: ShareContext = {
  kind: "vessel",
  slug: "antarctic_endurance",
  url: "https://krill-free.org/en/vessels/antarctic_endurance",
  title: "Vessel dossier - Antarctic Endurance",
};

const INCIDENT_CTX: ShareContext = {
  kind: "incident",
  slug: "2026-04-28-antarctic-endurance-zone-entered-d1mpa",
  url: "https://krill-free.org/en/incident/2026-04-28-antarctic-endurance-zone-entered-d1mpa",
  title: "⚠ Antarctic Endurance entered MPA-SOISS - krill-watch",
  hashtags: ["krillwatch", "OSINT", "MPA"],
};

describe("defaultHashtags", () => {
  it("returns the kind-default tags when no hashtags are supplied", () => {
    expect(defaultHashtags(VESSEL_CTX)).toEqual(["krillwatch", "OSINT"]);
  });

  it("returns the caller-supplied tags when present", () => {
    expect(defaultHashtags(INCIDENT_CTX)).toEqual(["krillwatch", "OSINT", "MPA"]);
  });

  it("returns the campaign defaults for the campaign kind", () => {
    expect(
      defaultHashtags({
        kind: "campaign",
        slug: "krill",
        url: "https://krill-free.org/en/campagnes/krill",
        title: "campaign",
      }),
    ).toEqual(["krillwatch", "CPWF", "OceanProtection"]);
  });
});

describe("tweetIntent", () => {
  it("targets twitter.com/intent/tweet with text, url, and comma-joined hashtags", () => {
    const url = new URL(tweetIntent(VESSEL_CTX));
    expect(url.origin + url.pathname).toBe("https://twitter.com/intent/tweet");
    expect(url.searchParams.get("text")).toBe(VESSEL_CTX.title);
    expect(url.searchParams.get("url")).toBe(VESSEL_CTX.url);
    expect(url.searchParams.get("hashtags")).toBe("krillwatch,OSINT");
  });
});

describe("blueskyIntent", () => {
  it("inlines title, url, and #-prefixed hashtags into the compose text body", () => {
    const url = new URL(blueskyIntent(INCIDENT_CTX));
    expect(url.origin + url.pathname).toBe("https://bsky.app/intent/compose");
    const text = url.searchParams.get("text") ?? "";
    expect(text).toContain(INCIDENT_CTX.title);
    expect(text).toContain(INCIDENT_CTX.url);
    expect(text).toContain("#krillwatch");
    expect(text).toContain("#OSINT");
    expect(text).toContain("#MPA");
  });
});

describe("mastodonIntent", () => {
  it("composes against the user-supplied instance, normalising trailing slashes", () => {
    const url = new URL(mastodonIntent(VESSEL_CTX, "https://mastodon.social/"));
    expect(url.origin).toBe("https://mastodon.social");
    expect(url.pathname).toBe("/share");
    const text = url.searchParams.get("text") ?? "";
    expect(text).toContain(VESSEL_CTX.title);
    expect(text).toContain(VESSEL_CTX.url);
  });
});

describe("linkedInIntent", () => {
  it("targets the share-offsite endpoint with the canonical url only", () => {
    const url = new URL(linkedInIntent(VESSEL_CTX));
    expect(url.origin + url.pathname).toBe(
      "https://www.linkedin.com/sharing/share-offsite/",
    );
    expect(url.searchParams.get("url")).toBe(VESSEL_CTX.url);
    expect(url.searchParams.get("text")).toBeNull();
  });
});

describe("ogImageUrl", () => {
  it("encodes the slug into the api/og path for the right kind", () => {
    expect(ogImageUrl(VESSEL_CTX)).toBe("/api/og/vessel/antarctic_endurance");
    expect(ogImageUrl(INCIDENT_CTX)).toBe(
      "/api/og/incident/2026-04-28-antarctic-endurance-zone-entered-d1mpa",
    );
  });
});

describe("buildShareTitle", () => {
  it("renders FR vessel title with name + flag", () => {
    expect(
      buildShareTitle(
        { kind: "vessel", vesselName: "Antarctic Endurance", vesselFlag: "NOR" },
        "fr",
      ),
    ).toBe("📡 Antarctic Endurance (NOR) - dossier complet sur krill-watch");
  });

  it("renders EN vessel title without flag when not provided", () => {
    expect(
      buildShareTitle({ kind: "vessel", vesselName: "Saga Sea" }, "en"),
    ).toBe("📡 Saga Sea - full dossier on krill-watch");
  });

  it("falls back to a generic vessel title when name is missing", () => {
    expect(buildShareTitle({ kind: "vessel" }, "en")).toBe(
      "📡 Vessel tracked by krill-watch",
    );
  });

  it("renders FR incident title from a headline", () => {
    expect(
      buildShareTitle(
        { kind: "incident", headline: "Antarctic Endurance dans la MPA-SOISS" },
        "fr",
      ),
    ).toBe("⚠ Antarctic Endurance dans la MPA-SOISS - suivi via krill-watch");
  });

  it("renders EN campaign title from a campaign name", () => {
    expect(
      buildShareTitle({ kind: "campaign", campaignName: "Krill" }, "en"),
    ).toBe("🌊 Campaign tracker: Krill - krill-watch (Captain Paul Watson Foundation)");
  });
});
