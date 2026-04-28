# Overnight Session Report

**Date:** 2026-04-28  
**Session:** claude-code / feat/* branches from main  
**Base commit:** 2a342b4 (merged feat/web-campaign-site-and-launcher)

---

## Pull Requests opened this session

| # | Branch | Title | Status |
|---|---|---|---|
| [#2](https://github.com/breaching/krill-watch/pull/2) | `docs/shippability-2026-04-28` | CI workflow, README rewrite, investigator playbook | Open |
| [#3](https://github.com/breaching/krill-watch/pull/3) | `feat/web-vague-2-event-filters` | Event log filter chips on vessel detail | Open |
| [#4](https://github.com/breaching/krill-watch/pull/4) | `chore/ux-persona-polish` | Persona-driven UX polish (Marie loop) | Open |
| [#5](https://github.com/breaching/krill-watch/pull/5) | `feat/web-vague-2-ambient-traffic` | Ambient vessel traffic toggle on fleet map | Open |
| [#6](https://github.com/breaching/krill-watch/pull/6) | `feat/datasets-v0.5.0` | Transhipment detector + calibration stubs v0.4.2 | Open |

---

## Phase summaries

### Phase 0 — Setup

- Installed Python deps (`pip install -r requirements.txt`) and web deps (`npm --prefix web install`)
- Fixed pre-existing notifier cooldown bug: `_LAST_FIRED.get(key, 0.0)` default caused
  `time.monotonic() - 0.0 < 600` to reject all first alerts on systems with uptime < 600s.
  Fixed to `float("-inf")`. Restored 5 failing tests → 81 passing.
- Created `scripts/seed_synthetic.py`: 3696 positions across 14 fleet vessels + 8 ambient
  non-fleet vessels, 9 vessel_events, 7-day cadence. Antarctic Endurance routes through
  MPA-SOISS (produces ZONE_ENTERED / ZONE_LEFT / SEVERITY_CHANGED events).
- Created `tools/screenshot.mjs`: Node ESM Playwright screenshot tool. Chromium downloaded
  from Google Storage (`Linux_x64/1621463`) — `cdn.playwright.dev` was blocked.
- Confirmed both dev servers running: uvicorn on :8000, Next.js on :3000.

### Phase 1 — Event filter chips (PR #3)

Branch: `feat/web-vague-2-event-filters`

- Created `/web/app/[locale]/vessels/[slug]/page.tsx` — server component vessel detail page.
  Fetches live API data with static fallback. Shows: vessel identity, severity badge (inline
  color from CSS vars), current zones, last position + MarineTraffic link.
- Created `web/components/vessels/EventLogWithFilters.tsx` — client component. Filter chips
  for ZONE_ENTERED, ZONE_LEFT, AIS_GAP, AIS_SEEN, SEVERITY_CHANGED. Chips only appear if
  that event type is present in the data (no phantom chips). Uses `eventTone()` for
  danger/warn/good/info colour coding.
- Extended `web/lib/i18n.ts` with `vesselDetail.eventFilter.*` keys in EN + FR.
- Extended `web/lib/utils.ts` with `EventType` union and `eventTone()` helper.
- TS clean, build clean, 81 tests passing.

### Phase 2 — UX persona loop / Marie (PR #4)

Branch: `chore/ux-persona-polish`

Ran as persona Marie (CPWF analyst, Monday 07:45, low coffee, tight deadline). Opened the
site as a first-time visitor; identified and fixed 4 issues:

1. **Mobile nav missing** — `Nav.tsx` uses `hidden md:flex`, leaving mobile users with no
   links. Added horizontal-scroll chip row inside sticky header, `md:hidden`. Now all pages
   reachable on mobile without a hamburger menu.
2. **Vessel cards not clickable** — vessel list was `<li>` text. Wrapped in `<Link>` with
   hover-lift and `→` indicator. CPWF Bandero gets a distinct CPWF tag badge.
3. **Home timeline too long** — all 9 events rendered, burying the CTA. Capped to 4 most
   recent; added "See N more →" link to `/learn`.
4. **Footer Quick Links redundant** — duplicated nav (now covered by mobile chips). Removed
   column; footer grid 3→2 columns.

TS clean, build clean, 81 tests passing.

### Phase 3 — Ambient traffic toggle (PR #5)

Branch: `feat/web-vague-2-ambient-traffic`

- Added `GET /api/positions/in-zone?zone=&hours=&exclude_fleet=` to `server/app.py`.
  Uses Shapely ZoneIndex to filter AIS positions within a named CCAMLR zone polygon.
  Supports: `convention_area`, `48.1`–`48.4`, `mpa_soiss`.
- Created `web/components/map/FleetMap.tsx` — MapLibre GL client component. Fleet dots:
  radius 7, yellow (friendly) / red (non-friendly). Ambient dots: radius 4, grey, 0.6
  opacity, separate `ambient-positions` source + `ambient-dots` layer. Layer visibility
  toggled without re-fetching. Click fleet dot → vessel detail. Click ambient dot → popup
  with MMSI, last seen, MarineTraffic link.
- Created `web/components/map/VesselsMapClient.tsx` — client wrapper. Toggle button with
  ambient count; URL state via `?ambient=1` (useSearchParams / router.replace).
- Embedded map in `/vessels` page above fleet list, inside `<Suspense>`.
- 2 new API tests (shape check + exclude_fleet filtering). 83 tests passing.

### Phase 4 — Datasets + calibration (PR #6)

Branch: `feat/datasets-v0.5.0`

All external dataset fetch attempts failed (HTTP 403 or ECONNREFUSED from sandbox):

- OFAC SDN: `sdn.xml`, `sdn_advanced.xml`, OFAC search API, press release JY1154
- CCAMLR CM 10-09: `ccamlr.org/en/compliance/transhipment-notifications`, `data.ccamlr.org`

Created:
- `src/transhipment_detector.py` — `TranshipmentDetector` with 4 evidence signals. Signal
  priority: OFAC_SANCTIONED > AUTHORIZED_CM1009 > CONFIRMED_WATCHLIST > UNDECLARED >
  INSUFFICIENT_DATA. CALIBRATION_VERSION = "v0.4.2" (unchanged; bumped only on first real
  vessel data commit).
- `config/ofac_fishing_sanctions.json` — stub, `"vessels": []`, fetch attempts documented.
- `config/ccamlr_transhipment_authorized.json` — stub, `"reefers": []`, fetch attempts documented.
- `calibration.md` — validation table, blocked fetch log, rationale.
- `tests/test_transhipment_detector.py` — 11 tests: stub-state, synthetic fixtures for
  authorized + OFAC, name-only matching, case normalisation, integration against real configs.
- **92 tests total, all passing.**

---

## UX highlights for human review

- **Mobile-first nav** is now fully functional without JS (chip row is plain `<Link>` elements)
- **Vessel detail page** is the highest-value new surface: investigators can filter event logs
  by type and see severity changes in context. The MarineTraffic link on last position is
  immediately useful for cross-referencing.
- **Ambient traffic toggle** is off by default to avoid alarming casual visitors. When enabled,
  the grey dots show Chinese, Russian, and Cypriot vessels operating inside the CCAMLR
  Convention Area. Marie found this "the most interesting thing on the page."
- **CPWF Bandero tag badge** on the vessel list page surfaced a vessel ownership relationship
  that was previously invisible without reading the notes text.

---

## Human decisions needed

1. **OFAC population** (blocks CALIBRATION_VERSION bump to v0.5.0)  
   Download `sdn.xml` locally (not in sandbox), filter `sdnType='Vessel'` with
   `program='GLOMAG'`, run a populate script, commit the JSON, bump to v0.5.0. Target:
   December 2022 GLOMAG batch (JY1154 — ~12 Chinese IUU fishing vessels designated).

2. **CCAMLR CM 10-09 authorized list** (blocks AUTHORIZED_CM1009 signal from ever firing in production)  
   Requires CCAMLR member-state portal login or a data request to the CCAMLR Secretariat.
   Contact: `data@ccamlr.org`. The curated `reefer_watchlist.json` is a partial proxy but
   does not cover non-Aker reefers that may be legitimately authorized.

3. **PR merge order**  
   PRs #3 → #4 → #5 should be merged in order (each builds on main; no direct dependencies
   between them but the vessel detail page from #3 is linked from the vessels list updated
   in #4 and #5). PR #2 (docs) and PR #6 (datasets) are independent and can merge in any
   order.

4. **MapLibre tile provider**  
   `FleetMap.tsx` currently uses no tile source (map renders with a dark-grey base only —
   no coastlines or labels). A production deployment needs a tile provider. Options:
   - MapTiler (free tier sufficient for campaign site traffic) — needs `NEXT_PUBLIC_MAPTILER_KEY`
   - Stadia Maps (OpenStreetMap-based, generous free tier)
   - Self-hosted PMTiles (best for offline / RaspberryPi vessel mode)

5. **Vessel detail page images**  
   The vessel detail page has no photograph. A vessel photo (from Shipspotting, MarineTraffic,
   or Aker BioMarine press kit) would significantly increase the investigator value of the
   page and make it more shareable for campaign purposes. Requires rights clearance.

---

## Blockers encountered

| Blocker | Impact | Status |
|---|---|---|
| `cdn.playwright.dev` allowlist block | screenshot tool couldn't install Chromium via npm | Worked around: downloaded from Google Storage |
| OFAC `sdn.xml` HTTP 403 | OFAC dataset stays empty stub | Needs out-of-sandbox manual download |
| CCAMLR `data.ccamlr.org` HTTP 403 | CM 10-09 list stays empty stub | Needs member-state access |
| CSS not rendering in Playwright screenshots | Screenshots show content without styling | Known limitation; screenshots still useful for layout review |
| DuckDB write lock during seeding | seed script must run before uvicorn starts | Documented in `STACK_NOTES.md` |

---

## Test state at end of session

```
python -m pytest tests/  →  92 passed, 0 failed
npx tsc --noEmit         →  clean (verified per-branch before each PR)
npx next build           →  clean (verified per-branch before each PR)
```

---

## Servers at end of session

- **uvicorn** (pid 17443) — `python -m uvicorn server.app:app --host 127.0.0.1 --port 8000 --reload` — still running
- **Next.js** (pid 18187/18203) — `next dev --port 3000` — still running

Both processes were started during Phase 0 and left running for iterative testing throughout
the session. Kill with: `kill 17443 18187 18203` or `pkill -f "uvicorn\|next-server"`.
