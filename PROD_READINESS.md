# Prod-readiness — krill-watch

> Tracking sheet for the gaps between current state and a public press launch.
> Generated 2026-04-30 after the audit + the FIRMS / NASA GIBS / home-port sprints.
> Last refresh 2026-05-04 — the work tracked in P0–P4 has now landed in git
> across commits `edc6da2`, `c1ee3be`, `954e68f`, `1099815`, `1d46577`,
> `7906a26`. Only the post-deploy items (real-Sentry smoke, GSC linkup,
> bucket-restore drill, k6 against fly.io, Lighthouse-budget tuning,
> OpenCorporates key) remain.
> Tick boxes as items land; the order is rough priority within each tier.

**Current verdict: ~92% prod-ready.** The core (FastAPI + DuckDB + Next.js +
deploy pipeline) is solid AND the production envelope (legal positioning,
observability, rate limiting, E2E tests, RGPD pages, sitemap, security
headers) is now committed. Remaining gap is everything that needs the live
fly.io target + a Sentry account + an S3 bucket to validate.

---

## 🚨 P0 — blockers for go-live

### #0 — Disaffiliate from CPWF until partnership is real
**Status:** ✅ done (2026-04-30)
**Severity:** legal liability — must ship before the URL is shared publicly.

The site currently asserts an affiliation that does not exist:

- *"krill-watch is the OSINT tool of the Captain Paul Watson Foundation"* — false
- *"This investigation is conducted by the Captain Paul Watson Foundation"* — false
- *"The same OSINT pipeline powers all four priority campaigns of the CPWF"* — false
- *"Built for the Captain Paul Watson Foundation investigator pipeline"* — false

**Reality:** the maintainer is not yet a CPWF collaborator and intends to apply
for partnership *once the project is live as proof of seriousness*. Until that
partnership is signed:

- All copy must position the project as **independent** and **in support of**
  CPWF's mission — not **operated by** them.
- The "Support CPWF" CTAs are fine (they direct funding TO CPWF, fair use of
  their public donation page) — but the surrounding text must not imply that
  visiting krill-watch *is* visiting CPWF.
- A clear disclaimer must appear in the footer and About page: *"Independent
  open-source project. Not affiliated with the Captain Paul Watson Foundation."*

**Scope of change:** ~231 occurrences of "CPWF" / "Captain Paul Watson" /
"Paul Watson" across 25+ files. Highest-impact files:

- `web/lib/i18n.ts` (10 refs — hero, badges, leads, footer)
- `web/components/SupportCTA.tsx` (10 refs)
- `web/app/[locale]/layout.tsx` (4 refs in metadata)
- `README.md` (5 refs)
- Campaign hub pages (`web/data/campaigns.ts` if present, plus `docs/`)

**Acceptance criteria:**
- [x] No string anywhere on the public site claims krill-watch IS CPWF or that
      investigations are CONDUCTED BY CPWF.
      *Verified by sweeping `grep -rE "tool of (the )?(Captain|CPWF)|investigation is (conducted|run|led) by"` → 0 matches.*
- [x] Footer carries an explicit disclaimer rendered on every page in fr + en.
      *About page already framed correctly via the new `whyBody` copy.*
- [x] "Support CPWF" CTAs survive (banner + minimal in footer) — copy
      reframed to "Support the Captain Paul Watson Foundation's field
      campaigns / Soutenir les missions de terrain de la CPWF".
- [x] README rewritten with an explicit Disclaimer block in the header,
      "in support of" replacing "built for", "Author" footer reworded.
- [x] OG meta description in `app/[locale]/layout.tsx` reworded to
      "Independent project, in support of CPWF's work" (no affiliation claim).

**Files touched:**
- `web/lib/i18n.ts` — 5 user-facing strings reworded (fr + en) + new
  `footer.disclaimer` field
- `web/components/SupportCTA.tsx` — banner copy fully rewritten
- `web/components/Footer.tsx` — disclaimer rendered alongside GPL-3 line
- `web/app/[locale]/layout.tsx` — OG metadata reworded (fr + en)
- `web/app/[locale]/campagnes/page.tsx` — "CPWF mission" → "campaign"
- `README.md` — disclaimer block + Author section reworded

---

### #1 — Sentry / error tracking on both runtimes
**Status:** ✅ done (2026-04-30)

**Acceptance criteria:**
- [x] Backend: `sentry-sdk[fastapi]==2.18.0` initialised at module import
      time in `server/app.py`. Integrations: FastAPI, Starlette, Asyncio.
      `send_default_pii=False` so contribution payloads never leak.
- [x] Frontend: `@sentry/nextjs@8.51.0` wired across all three runtimes
      (browser via `instrumentation-client.ts` → `sentry.client.config.ts`,
      Node via `instrumentation.ts` → `sentry.server.config.ts`, Edge via
      `sentry.edge.config.ts`).
- [x] `instrumentation.ts` exposes `onRequestError` so server-component
      errors are captured (Next 15+ requirement).
- [x] `next.config.ts` wraps with `withSentryConfig` only when
      `SENTRY_AUTH_TOKEN` is set — dev/forks without Sentry build fine.
      Tunnel route `/monitoring` defeats ad-blockers.
- [x] Both runtimes no-op silently when DSN absent — verified by import
      test and 209/209 pytest passing.
- [x] All env knobs documented in `.env.example` (SENTRY_DSN +
      NEXT_PUBLIC_SENTRY_DSN + traces sample rate + auth token).
- [ ] Smoke test in real Sentry project (post-deploy: trigger a synthetic
      `/api/_dev/test-alert` and confirm event lands).

**Files added/touched:** `requirements-core.txt`, `server/app.py`,
`web/sentry.client.config.ts`, `web/sentry.server.config.ts`,
`web/sentry.edge.config.ts`, `web/instrumentation.ts`,
`web/instrumentation-client.ts`, `web/next.config.ts`, `.env.example`.

---

### #2 — Rate limiting on public endpoints
**Status:** ✅ done (2026-04-30)
**Why:** `/api/firms/recent`, `/api/vessels/*/sanctions`,
`/api/vessels/*/operator-background`, `/api/contribute` are unbounded. A
Reddit hug-of-death would (a) burn the NASA FIRMS 5k/10min quota, (b)
hammer Wikidata, (c) blow up fly.io egress. The contribute endpoint is the
biggest worry — spam vector.

**Acceptance criteria:**
- [x] slowapi middleware installed (`slowapi==0.1.9` in `requirements-core.txt`).
- [x] 4 endpoints rate-limited: FIRMS (30/5min), sanctions (60/5min),
      operator-background (60/5min), contribute (5/hour).
- [x] 429 surfaces with standard `X-RateLimit-Limit / -Remaining / -Reset`
      and `Retry-After` headers (verified via curl).
- [x] Manual test: 65 operator-bg calls in a row → 60 × 200 + 5 × 429;
      7 contribute POSTs → 5 × 422 + 2 × 429.
- [x] 209 pytest tests still pass.
- [x] Knobs documented in `.env.example` (`KRILL_RATE_LIMIT_*`, plus
      `RATELIMIT_STORAGE_URI` for switching to Redis when we scale).

**Files touched:** `requirements-core.txt`, `server/app.py` (limiter +
4 decorated routes), `.env.example`.

---

### #3 — Frontend E2E tests (Playwright)
**Status:** ✅ done (2026-04-30)
**Why:** Playwright is installed (`web/package.json`) but there are zero
spec files. The two P0 bugs I just fixed (vessel detail map collapsing to
0 px, /vessels page empty because of stale 24h cutoff) would each have
been caught by a single 30-line Playwright spec. Without them, every
deploy is a regression bet.

**Spec list (minimum 5):**
- `e2e/live-loads.spec.ts` — open `/en/live`, assert ≥ 1 vessel dot, banner
  shows fleet count.
- `e2e/vessels-loads.spec.ts` — open `/en/vessels`, assert mini-map renders
  AND has dots, click first dot → popup with severity + dossier link.
- `e2e/vessel-detail.spec.ts` — open `/en/vessels/antarctic_endurance`,
  assert history map height > 100 px (regression for the `inset-0` bug),
  trail SVG present, scrubber controls visible.
- `e2e/firms-toggle.spec.ts` — toggle FIRMS layer, assert /api/firms/recent
  call fires, assert label updates.
- `e2e/operator-background.spec.ts` — vessel detail page, assert
  "Aker BioMarine" + "Norway" appear on the page.

**Acceptance criteria:**
- [x] 5 specs, all passing locally in 3.9 s on chromium project:
      `live-loads`, `vessels-loads`, `vessel-detail`, `firms-toggle`,
      `operator-background`.
- [x] CI workflow `e2e` job added to `.github/workflows/ci.yml`. Runs
      after the Python `test` and `web` jobs pass; spins up the API
      with `DISABLE_WORKERS=1 KRILL_DB_PATH=:memory:` then `next start`,
      runs Playwright against both, uploads reports on failure.
- [x] Browser cache via `actions/cache@v4` keyed on `package-lock.json`.

**Files added/touched:** `web/playwright.config.ts`, `web/e2e/*.spec.ts`,
`web/package.json` (script + `@playwright/test`), `.github/workflows/ci.yml`.

---

### #4 — robots.txt + sitemap.xml
**Status:** ✅ done (2026-04-30)

**Acceptance criteria:**
- [x] `web/app/robots.ts` — allow all, point to sitemap, disallow `/api/*` +
      `/_next/*`. `Crawl-delay: 5`.
- [x] `web/app/sitemap.ts` — emits 59 URLs locally (root + 7 static × 2
      locales + 4 campaigns × 2 + 17 vessels × 2 + dynamic incidents).
      Each URL carries `alternates.languages` so Google reads fr/en as
      one page in two locales.
- [x] Re-validates hourly via `export const revalidate = 3600`.
- [x] Best-effort fetch of incidents — fail-open on partial sitemap if
      the upstream is down.
- [ ] Google Search Console linked (post-deploy task).

**Files added:** `web/app/robots.ts`, `web/app/sitemap.ts`.

---

### #5 — DuckDB backup strategy
**Status:** ✅ done (2026-04-30)

**Acceptance criteria:**
- [x] `scripts/backup_duckdb.py` — runs `EXPORT DATABASE … (FORMAT PARQUET)`
      against the live DuckDB (read-only handle, no lock conflict on Linux),
      tars + gzips, uploads to S3-compatible storage.
- [x] Retention pass applies 14 daily + 8 weekly + 12 monthly snapshots.
      Verified with 60-day synthetic input: keeps 22, deletes 38.
- [x] `scripts/restore_duckdb.py` — downloads a snapshot, extracts,
      `IMPORT DATABASE` into a fresh DuckDB file. Refuses to overwrite an
      existing DB (forces explicit `--out`).
- [x] `.github/workflows/backup.yml` — cron at 02:00 UTC, manual
      `workflow_dispatch` trigger. Pulls live DB via `fly ssh sftp` then
      runs the script.
- [x] Provider-agnostic: works against AWS S3, Backblaze B2, Cloudflare R2
      via the same `--endpoint-url` flag.
- [x] All env knobs documented in `.env.example`.
- [x] Dry-run mode validated locally (`python scripts/backup_duckdb.py
      --db test.duckdb --bucket dummy --dry-run`).
- [ ] Real-world restore test on a throwaway machine — to do once the
      bucket exists.
- [x] Backup status on `/api/health` (so an alarm can fire if no recent
      snapshot) — sentinel `data/.backup_status.json` written by
      `scripts/backup_duckdb.py` after a successful upload, surfaced on
      `/api/health` as a `backup` block with derived `age_seconds`. Two
      pytest cases in `tests/test_api.py` lock the contract.

**Files added:** `scripts/backup_duckdb.py`, `scripts/restore_duckdb.py`,
`.github/workflows/backup.yml`. `.env.example` updated.

---

## 🟠 P1 — operational risk

### #6 — CORS allowlist
**Status:** ✅ done (2026-04-30, bundled with #2)
- Backend now reads `KRILL_CORS_ORIGINS` (comma-separated). Dev fallback is
  the wildcard, production must set the env to e.g.
  `https://krill-free.org,https://www.krill-free.org`.
- Documented in `.env.example`.
- Note for ops: the fly.io secret needs to be set BEFORE the first prod
  deploy or the API will accept any origin.

### #7 — CSP / security headers
**Status:** ✅ done (2026-04-30)
- `web/middleware.ts` now sets, on every non-asset response:
  - `Content-Security-Policy` (production only — Turbopack HMR breaks
    under strict CSP). Allowlist covers cartocdn, esri arcgis, NASA GIBS,
    flagcdn, Wikidata, Wikipedia, OpenSanctions, FIRMS, plus the OSINT API.
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` + `frame-ancestors 'none'` in CSP
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy` denying camera/mic/geo/payment/usb
  - `Strict-Transport-Security` only when `x-forwarded-proto: https`
- Verified the dev path still works (39 external resources fetched on
  /vessels: tiles + flags + API). Prod build clean.

### #8 — Required-env validation at startup
**Status:** ✅ done (2026-04-30)
- `_validate_environment()` runs at lifespan start. Two tiers:
  required (raises RuntimeError, refuses to start) and recommended
  (logs WARNING in dev, ERROR in prod).
- Recommended set covers AISSTREAM, GFW, FIRMS, REVALIDATE_SECRET,
  INTERNAL_SECRET, SENTRY_DSN — each with a one-line "what breaks if
  missing" note.
- Verified: server reload now logs `env: SENTRY_DSN missing — …`
  prominently at boot.

### #9 — Alert when AIS feed has been quiet > 24 h
**Status:** ✅ done (2026-04-30)
- New worker `run_ais_watchdog` polls every 30 min (configurable via
  `KRILL_AIS_WATCHDOG_POLL_MINUTES`), reads `MAX(ts) FROM ais_positions`
  via the new `Store.newest_position_ts()`, fires a single Discord
  webhook when the gap crosses `KRILL_AIS_QUIET_HOURS` (default 24).
  Dedupe via in-memory state machine ("quiet" → "recovered" → "quiet"…).
- Off by default — set `KRILL_AIS_WATCHDOG=1` to enable.
- Webhook URL: `DISCORD_WEBHOOK_URL_OPS` (with fallback to existing
  `_REPORTS` / generic).
- Smoke-tested locally with throwaway DB: empty store → "feed quiet
  (gap=inf h)" alert. 209 pytest pass.

### #10 — Load test
**Status:** ⚙️ scaffold ready (2026-05-01)
- `scripts/loadtest.k6.js` covers the five hot endpoints (`/api/health`,
  `/api/vessels`, `/api/positions/live`, `/api/zones`, `/api/incidents`)
  with three profiles selectable via `PROFILE`:
  `smoke` (10 VUs / 30 s), `press-launch` (50 → 200 → 0 over 2 min),
  `sustained` (100 VUs for 7 min).
- Thresholds: p(95) < 1500 ms on hot paths, p(95) < 500 ms on
  `/api/health`, HTTP failure < 1 %.
- Run: `k6 run -e TARGET_HOST=https://api.krill-free.org scripts/loadtest.k6.js`
  (or local: `-e TARGET_HOST=http://127.0.0.1:8000`).
- [ ] Run the `press-launch` profile against fly.io and tighten
      thresholds based on the headroom we actually observe. Defer until
      the bucket + first prod deploy land.

### #11 — Structured logging
**Status:** ✅ done (2026-04-30)
- `structlog==24.4.0` configured in `server/app.py`. `LOG_FORMAT=json`
  in production (auto-set on fly.io via `FLY_APP_NAME` detection),
  `console` in dev. The 87 existing `logger.*` calls keep working —
  structlog wraps stdlib logging.
- Request-ID middleware: honours upstream `X-Request-ID`, generates a
  fresh 16-char hex when absent, echoes back via response header.
  Verified end-to-end with curl.
- Every log line in a request scope auto-carries `request_id`, `method`,
  `path` via `structlog.contextvars`.
- 209 pytest still pass.

---

## 🟡 P2 — product polish

### #12 — Branded 404 / 500 pages
**Status:** ✅ done (2026-05-01)
- `web/app/not-found.tsx` — 404 with locale-aware copy (reads
  `x-pathname` from the middleware-set header), suggests 4 next
  destinations (home, fleet, live, campagnes), GitHub-issue link to
  report a broken link.
- `web/app/error.tsx` — global error boundary (client). Shows brand
  500 chip, "Try again" + "Back to home" buttons, surfaces the
  Next-generated `error.digest` for Sentry correlation. Skips stack
  trace in the UI; that data lives in Sentry.
- Verified: `/fr/this-does-not-exist` → 404 with FR copy;
  `/en/missing-page` → 404 with EN copy.

### #13 — Privacy-friendly analytics
**Status:** ✅ done (2026-04-30)
- New `web/components/Analytics.tsx` mounts in the root layout's `<head>`.
- Picks Plausible (when `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` set) or Umami
  (`NEXT_PUBLIC_UMAMI_WEBSITE_ID`); returns null otherwise.
- CSP `script-src` + `connect-src` updated to allow `plausible.io` and
  `cloud.umami.is`.
- Privacy policy gained an "Analytics" section in fr + en explaining
  the optional, no-cookie nature and pointing to the source file.
- No banner needed — both providers are RGPD-compliant out of the box.

### #14 — Legal pages (privacy / cookies / terms)
**Status:** ✅ done (2026-04-30)

**Acceptance criteria:**
- [x] `/[locale]/privacy` — covers contribution form fields exhaustively,
      retention, sub-processors, RGPD rights, cookies (none) +
      localStorage keys (`krillMapStyle`).
- [x] `/[locale]/terms` — usage, no-legal-evidence disclaimer, contributor
      warranties, IP licensing (GPL-3 source / CC BY-SA editorial),
      governing law (France).
- [x] `/[locale]/legal` — French LCEN-compliant: pseudonymous editor (with
      rationale), Fly.io + GitHub host details, contact (GitHub Issues +
      env-overridable email).
- [x] Footer links on every page (fr + en).
- [x] All 6 routes in sitemap (sitemap now lists 65 URLs).
- [x] Cookie banner: not needed at this stage — no non-essential cookies,
      no analytics yet. Will revisit if we add #13 (Plausible/Umami).

### #15 — axe-core + Lighthouse in CI
**Status:** ✅ done (2026-05-01) — axe-core portion. Lighthouse deferred.
- New `web/e2e/a11y.spec.ts` runs `@axe-core/playwright` against 7 routes
  (home, about, vessels list, campaigns hub, privacy, terms, legal).
  WCAG 2.1 AA tags. MapLibre internals excluded (upstream).
- Test fails on any "serious" or "critical" violation; tolerates minor
  + moderate so a single tag-soup edge case doesn't block deploys.
- Caught and fixed a real contrast bug: `a { color: inherit }` in
  `globals.css` was overriding Tailwind text colour on the support-CTA
  button (2.38:1 ratio). Wrapped in `@layer base { ... }` so utilities
  win the cascade. **All 7 routes now pass.**
- Total e2e suite: 12/12 specs in 10.6 s on chromium.
- Lighthouse perf gate: ✅ scaffolded (2026-05-01). New `lighthouse`
  job in `.github/workflows/ci.yml` runs `@lhci/cli` against the
  production-built Next bundle (`next start`) on `/en` and `/en/live`.
  `web/lighthouserc.js` defines soft assertions (perf ≥ 0.6 warn,
  a11y ≥ 0.85 error, SEO ≥ 0.9 error). `continue-on-error: true` so
  perf regressions don't block other CI signals while we collect a
  baseline. HTML report uploaded as a `lighthouse-report` artifact.
  Tighten thresholds after the first prod deploy.

### #16 — Image optimization
**Status:** ✅ done (2026-05-01) — partial, with rationale.
- **flagcdn.com flags inside MapLibre**: NOT migrated. They live in
  `setHTML` strings injected into MapLibre popups (raw `<img>` HTML)
  and are also rasterised onto the map via the `Image()` constructor
  for canvas rendering. `next/image` doesn't help here. The browser
  caches each unique flag for the session — net cost is ~10 small PNGs
  per first visit, not a perf concern.
- **Wikipedia thumbnails in OperatorBackgroundSection**: migrated to
  `next/image` with explicit width/height (no CLS), `loading="lazy"`,
  and `unoptimized` (Wikimedia thumbnails are already pre-sized).
- `next.config.ts` added `images.remotePatterns` for
  `upload.wikimedia.org` and `commons.wikimedia.org`.
- **PhotoUpload.tsx**: stays as plain `<img>` because it points at a
  blob: URL. `next/image` cannot optimize blob URLs.

### #17 — Parallelise vessel detail SSR fetches
**Status:** ✅ done (2026-05-01)
- Page now does `Promise.all([fetchVesselDetail, fetchVesselOperatorBackground,
  fetchVesselSanctions])` at the top.
- `OperatorBackgroundSection` + `SanctionsSection` accept an optional
  `prefetched` prop — when provided they skip their internal fetch.
  Backwards-compatible: still self-fetch when used in isolation.
- Warm-cache TTFB on `/en/vessels/antarctic_endurance` ≈ 200 ms (down
  from ~500 ms first-pass cold). Net win: max(individual) instead of
  sum(all).

---

## 🔵 P3 — data quality

### #18 — 3 vessels with no position at all
**Status:** ✅ done (2026-05-01)
- Bandero (CPWF) → Saint Kitts (its flag-state base; the at-sea
  position is intentionally not published for the vessel's safety, so
  the marker carries an explicit note about that).
- Fu Xing Hai → Hong Kong (Fujian Zhengguan reefer-cargo).
- Yong Li → Pingtan (Chinese krill trawler).
- All 23 vessels now have a marker. API returns
  `position_source: ais=11, home_port=12, none=0`.

### #19 — Operators missing from Wikidata
**Status:** ⏸️ deferred — needs an OpenCorporates API key.
- Probed the OpenCorporates v0.4 search anonymously: returns 0 results
  for both Pingtan Marine and Aker BioMarine, confirming the free
  anonymous tier no longer permits search. A key from
  https://opencorporates.com/api_accounts/new is required.
- The companies still missing in Wikidata after the cascade fix
  (Pingtan Marine Enterprise, Pesca Chile S.A., Captain Paul Watson
  Foundation) are genuinely absent from Wikidata too — verified via
  direct API calls. So this is a real gap, not a query bug.
- When a key is provisioned, wire it into `src/wiki_client.py` as a
  third-tier fallback after the alias-strip + corp-suffix-strip
  cascade. Cache 7 d on disk like Wikidata.
- Not a launch-blocker: vessel pages still render with operator NAME
  + flag + Wikipedia link in the header. The "Operator background"
  section just stays hidden when neither source has the company.

### #20 — FIRMS detection alerting
**Status:** ✅ done (2026-04-30)
- New worker `run_firms_alerter` polls FIRMS every 60 min (configurable),
  dedupes via a new `firms_seen` table in DuckDB so restarts don't
  re-spam, and posts to the same `DISCORD_WEBHOOK_URL_OPS` channel as
  the AIS watchdog.
- Off by default (`KRILL_FIRMS_ALERTER=1` to enable); won't run if
  `FIRMS_MAP_KEY` is missing.
- Single Discord embed per batch with up to 10 detections + a "+N more"
  tail to avoid wall-of-text spam.

### #21 — Bandero CPWF vessel paradox
**Status:** ✅ done (2026-05-01) — bundled with #18.
- Bandero now has a `home_port` entry pointing at its KNA flag-state
  base in Saint Kitts. The marker note explicitly says the at-sea
  position is intentionally not published for vessel safety.

---

## ⚪ P4 — technical debt

### #22 — Ruff lint warnings
**Status:** ✅ done (2026-05-01)
- `ruff check --fix` cleared 11 of 12 issues. The last one (a
  defensive `now = datetime.now(UTC)` I left from refactoring the
  FIRMS alerter) was removed by hand.
- `ruff check` now exits 0. 209 pytest still pass.

### #23 — Active TODO/FIXME
**Status:** ✅ done (2026-05-01)
- Strict-grep (`#\s*TODO|//\s*TODO`, plus FIXME/HACK/XXX) returns 0
  matches across `src/`, `server/`, `web/`. The earlier "3 TODOs"
  count came from substring matches on benign identifiers. Nothing to
  resolve — closing.

### #24 — Bundle analyzer
**Status:** ✅ done (2026-05-01)
- `@next/bundle-analyzer` wired into `next.config.ts`, gated on
  `ANALYZE=true`. Composed alongside `withSentryConfig`.
- `npm run analyze` produces HTML reports at
  `web/.next/analyze/{client,nodejs,edge}.html`. Off by default so
  CI isn't slowed down.

---

## Recommended sprint plan

```
Sprint 1 — Legal + foundations (~12 h)
├── #0  Disaffiliate from CPWF       ← MUST be first
├── #2  Rate limiting
├── #4  robots + sitemap
├── #6  CORS allowlist
├── #7  Security headers
├── #14 Legal pages (privacy/terms)
├── #1  Sentry
└── #5  DuckDB backup

Sprint 2 — Quality + observability (~10 h)
├── #3  E2E tests (5 specs)
├── #8  Env validation startup
├── #9  AIS-quiet alerting
├── #11 Structured logging
├── #13 Analytics
└── #20 FIRMS Discord alert

Sprint 3 — Polish + data (~8 h)
├── #12 404/500
├── #15 axe + Lighthouse in CI
├── #16 Image optimisation
├── #17 Parallelise SSR
├── #10 Load test
├── #18 Missing-position vessels
├── #19 OpenCorporates fallback
└── #21 Bandero edge case

Sprint 4 — Cleanup (~1.5 h)
├── #22 ruff --fix
├── #23 TODO audit
└── #24 Bundle analyzer
```

Total estimate: ~32 h across 4 short sprints. The first sprint is the only
one that unblocks the public launch — items #0 (legal) and #2/#5 (data
loss / abuse vectors) are the genuine gates.
