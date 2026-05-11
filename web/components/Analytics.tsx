// Privacy-friendly analytics loader.
//
// Picks one of:
//   * Plausible Community Edition self-hosted, OR
//   * plausible.io managed, OR
//   * Umami self-hosted, OR
//   * nothing at all (default)
//
// All four read from `NEXT_PUBLIC_*` env vars at build time so a fork can
// strip analytics without touching the source. None of them set cookies
// - that's why the privacy policy doesn't carry a banner.
//
// We deliberately do NOT auto-include any tracker on routes that the user
// might consider sensitive (the contribute page collects data about
// vessels and their personal email - even an anonymous pageview ping
// would feel weird there). The `<Analytics route="public" />` API lets
// the layout opt routes in.

type Props = {
  // Tag the route so we can revisit later if we add per-route exclusions.
  // Right now every route gets the same treatment.
  route?: string;
};

const PLAUSIBLE_DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
const PLAUSIBLE_SCRIPT_SRC =
  process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_SRC ||
  "https://plausible.io/js/script.outbound-links.js";

const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
const UMAMI_SCRIPT_SRC =
  process.env.NEXT_PUBLIC_UMAMI_SCRIPT_SRC || "https://cloud.umami.is/script.js";

export function Analytics(_props: Props) {
  // Plausible takes precedence when both are configured.
  if (PLAUSIBLE_DOMAIN) {
    return (
      // eslint-disable-next-line @next/next/no-sync-scripts
      <script
        defer
        data-domain={PLAUSIBLE_DOMAIN}
        src={PLAUSIBLE_SCRIPT_SRC}
      />
    );
  }
  if (UMAMI_WEBSITE_ID) {
    return (
      // eslint-disable-next-line @next/next/no-sync-scripts
      <script
        defer
        data-website-id={UMAMI_WEBSITE_ID}
        src={UMAMI_SCRIPT_SRC}
      />
    );
  }
  return null;
}

export default Analytics;
