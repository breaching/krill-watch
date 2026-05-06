# krill-watch

**Independent open-source maritime OSINT dashboard — Antarctic krill, commercial whaling, and IUU fishing.**

> **Disclaimer.** krill-watch is a personal, independent project built by a supporter of the [Captain Paul Watson Foundation](https://www.paulwatsonfoundation.org/) and [Sea Shepherd](https://seashepherd.org/), and someone who cares about the IUU-fishing fight. It is **not affiliated** with either organisation. The tool is built in support of the kind of campaigns these groups run (Krill Wars, anti-whaling, IUU exposure) and routes its donate CTA to CPWF, but no formal partnership exists at the time of writing.

[![CI](https://github.com/breaching/krill-watch/actions/workflows/ci.yml/badge.svg)](https://github.com/breaching/krill-watch/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.11%20%7C%203.12-blue)](requirements-core.txt)
[![Node](https://img.shields.io/badge/node-20%2B-green)](web/package.json)

---

## What it does

- **Multi-mission vessel tracker** — four campaigns share the same pipeline: krill (CCAMLR-licensed Antarctic trawlers), whaling (Kangei Maru + Icelandic Hvalur), Galápagos (Chinese DWF squid jiggers), West Africa (Chinese + Russian super-trawlers in Senegal/Mauritania/Guinea EEZs). Vessels are grouped by mission on the catalogue page with mission-coloured badges.
- **Live AIS triage dashboard** — a Next.js investigator UI at `web/` that aggregates fleet positions, zone transitions, and severity alerts on a per-vessel basis. Home page surfaces CRITICAL and SUSPICIOUS vessels immediately; vessel detail shows a full-bleed MapLibre track with a configurable time window (24 h → 90 d).
- **Bilingual campaign hubs** — `/[locale]/campagnes/<slug>` for each of the four campaigns: editorial intro, legal frame, fleet roster, season calendar, and source list. Hreflang fr↔en across the whole site.
- **Auto-generated incident pages** — every protected-zone entry by a tracked vessel triggers an ISR page at `/[locale]/incident/<slug>` with severity chip, headline, 7-day map trail centred on the event, campaign context, and sources. Detection → live page in under 5 s via a FastAPI → Next.js revalidate webhook.
- **Dynamic OG images** — `/api/og/incident/<slug>`, `/api/og/vessel/<slug>`, `/api/og/campaign/<slug>` render 1200×630 PNGs at the edge for Twitter/Bluesky/Mastodon/LinkedIn share previews.
- **Public contribution form** — `/[locale]/contribuer` accepts vessel sightings, transhipment tips, AIS anomalies, and free-form testimony, with optional photo upload (5 MB max). Discord webhook notifies admins of new submissions without leaking submitter PII.
- **Weekly digest route** — `/[locale]/digest` exposes the existing transhipment-review HTML reports under stable Next.js URLs, with optional ISO-week deep links (`/digest/2026-W17`).
- **Live alerting** — Discord and Slack webhooks fire on CRITICAL events (zone entry into MPA / IWC sanctuary / EEZ, severity escalation). Rich embeds carry a clickable deep link straight to the vessel detail page **and the auto-generated `/incident/<slug>`** when applicable. Per-mission webhook routing supported (whaling alerts → separate channel from krill).
- **Multi-signal transhipment scorer** — for every GFW encounter event in a rolling window, six weighted signals (unauthorized reefer, AIS gap, IUU/sanctions hit, spatial anomaly, FOC flag, long duration) are evaluated and summed into a 0.00–0.90 score. Calibration frozen at **v0.4.2** — see [`calibration.md`](calibration.md) for the weight justifications and validation cases.
- **Weekly HTML review report** — a self-contained three-section report (§1 CRITICAL, §2 FLAGGED, §3 transparency) that can be forwarded as an email attachment. Generated automatically every Monday by GitHub Actions and (in production) by `scripts/run_weekly_report.sh` on the deployment VM.
- **FastAPI backend with DuckDB persistence** — positions, zone-transition events, vessel status, auto-incidents, and contributions land in a single DuckDB file. No external database required. A background SSE stream (`/api/stream`) pushes live updates to connected UIs.

---

## Run locally

```bash
git clone https://github.com/breaching/krill-watch.git
cd krill-watch

# Python deps (FastAPI, DuckDB, shapely, etc.)
pip install -r requirements-core.txt

# Node deps (root launcher + web/)
npm run setup

# Start both services — API on :8000, UI on :3000
npm run dev
```

Open `http://localhost:3000/en`.

**Environment variables** — both are optional; the UI degrades gracefully without them:

| Variable | Purpose |
|---|---|
| `GFW_API_KEY` | Global Fishing Watch API v3 — enables encounter and gap enrichment |
| `AISSTREAM_API_KEY` | AISStream.io WebSocket — enables live AIS; without it, the dashboard runs on seeded/cached data |

Other variables (`DISCORD_WEBHOOK_URL`, `SLACK_WEBHOOK_URL`, `GFW_REFRESH_HOURS`, `DISABLE_WORKERS`, `LOG_LEVEL`) are documented in [`server/workers.py`](server/workers.py).

Need only the API? `npm run dev:api`. Need only the UI against a running API? `npm run dev:web-only`.

---

## Stack

- **Backend** — FastAPI + DuckDB, Python 3.11+. Zero external database; all persistence in a single `data/krill_watch.duckdb` file. Background workers for AISStream subscription and GFW profile refresh.
  - Key files: [`server/app.py`](server/app.py), [`server/store.py`](server/store.py), [`server/workers.py`](server/workers.py)
- **Frontend** — Next.js 15 (App Router, TypeScript), MapLibre GL JS, dark-matter basemap. Server components fetch directly from the FastAPI API on page load; client components subscribe to SSE for live updates.
  - Key files: [`web/app/[locale]/page.tsx`](web/app/%5Blocale%5D/page.tsx), [`web/lib/krill-watch.ts`](web/lib/krill-watch.ts)
- **Detector** — [`src/transhipment_detector.py`](src/transhipment_detector.py) + [`src/reefer_watch.py`](src/reefer_watch.py). Weights and validation cases in [`calibration.md`](calibration.md).
- **No external services required for local dev** — all data layers (config, zone polygons, vessel registry) are included as static JSON in [`config/`](config/).

```
krill-watch/
├── server/        FastAPI app, DuckDB store, AIS + GFW workers
├── src/           Shared library: detector, monitor, profiler, notifier
├── web/           Next.js investigator UI (App Router, MapLibre)
├── config/        Vessel registry, CCAMLR zone GeoJSON, watchlists
├── tests/         pytest suite (107 tests)
├── scripts/       One-off utilities (build_zones.py, verify_fleet.py, seed_for_screenshots.py)
├── templates/     Jinja2 templates for HTML evidence reports
├── data/          Runtime: DuckDB file, GFW cache, OSINT profiles (gitignored)
└── output/        Static one-shot exports (gitignored)
```

---

## Transhipment review (main investigator deliverable)

Weekly multi-signal review of suspect at-sea transhipments in the CCAMLR Convention Area.

```bash
python main.py --mode transhipment-review --since 7d --out output/transhipments_$(date +%Y-W%V).html
```

The rendered HTML report is self-contained — forward it as an email attachment, print to A4, or archive alongside an investigation.

The `/transhipments` page in the investigator UI provides the same view interactively, with day-range and tier filters.

> **Scoring is investigative, not evidentiary.** A score of 0.78 is a lead, not a verdict. Every flagged encounter requires independent verification (photographs, manifests, witness statements) before any public action. Scoring follows CCAMLR Conservation Measures 10-04 / 10-06 / 10-07 / 10-09.

**Tier thresholds**: `score ≥ 0.50` → FLAGGED · `score ≥ 0.75` → CRITICAL · Maximum reachable: 0.90.

Signal weights (v0.4.2):

| Signal | Weight | Reference |
|---|---|---|
| Reefer not on CM 10-09 authorized list | 0.25 | CM 10-09 |
| AIS gap during encounter | 0.20 | CM 10-04 |
| IUU list or sanctions hit | 0.20 | CM 10-06/07, OFAC SDN |
| Outside authorized transhipment zone | 0.15 | CM 10-09 spatial |
| Flag of Convenience | 0.05 | ITF FOC list |
| Duration > 6 h | 0.05 | Operational context |

See [`calibration.md`](calibration.md) for weight justifications, validation cases, and the re-calibration procedure.

**Live data sources powering the scorer:**
- **OpenSanctions** (`src/sanctions_client.py`) is queried at vessel-build time
  for SDN / EU / UK / UN / FOC / NCP-IUU matches. The frozen
  `config/ofac_fishing_sanctions.json` only acts as an offline fallback when
  the OpenSanctions API is unreachable (air-gapped runs, weekly digest jobs
  without network).
- **GFW v3 events `regions` block** (`src/osint_profiler._summarise_event_regions`)
  classifies fishing events against authoritative MPA / no-take / FAO / RFMO
  geofences. The simplified bboxes in `config/ccamlr_areas.geojson` are kept
  as a fallback for AIS-gap zone classification only.
- **Marine Regions** EEZ + GMR + IWC sanctuary GeoJSONs in
  `config/maritime_zones/` cover the Galápagos, Senegal, Mauritania, Guinea,
  and IWC Southern Ocean Whale Sanctuary campaigns.

**Remaining gaps** — scores keep an upper bound when:
- `config/ccamlr_transhipment_authorized.json` is still empty: the CM 10-09
  authorized reefer list is restricted (CCAMLR member-state portal). The
  curated `config/reefer_watchlist.json` covers the Aker BioMarine declared
  reefers used in our test cases. When an encounter cannot be matched against
  either list, the report shows a warning banner instead of asserting
  unauthorized status.

---

## Investigator playbook

Step-by-step workflows for weekly fleet triage, encounter deep-dives, and dossier preparation for external partners: [`INVESTIGATOR_PLAYBOOK.md`](INVESTIGATOR_PLAYBOOK.md).

---

## Status

| Feature | Status | Notes |
|---|---|---|
| Live AIS triage dashboard | Shipped | FastAPI + Next.js; triage, fleet map, vessel detail, transhipments UI |
| Transhipment detector | Shipped | v0.4.2 — six signals, 107 tests, weekly HTML report |
| Weekly HTML review report | Shipped | `python main.py --mode transhipment-review` |
| Investigator UI (`web/`) | Shipped | Home triage, `/vessels` fleet map, `/vessels/{slug}` full-bleed track, `/transhipments` review |
| Datasets compilation | Live + curated | OpenSanctions live (OFAC/EU/UN/UK/FOC), GFW-native MPA/RFMO regions, Marine Regions EEZs. CM 10-09 authorized-reefer list still requires CCAMLR member-state access. |
| RPi / offline vessel mode | Deferred | Architecture documented; hardware integration not yet implemented |

---

## Project structure

```
krill-watch/
├── main.py                    CLI entry point (one-shot exports)
├── server/                    Live FastAPI service
│   ├── app.py                   Routes + lifespan + SSE
│   ├── store.py                 DuckDB persistence layer
│   ├── workers.py               AISStream + GFW background tasks
│   └── zones.py                 Shapely geofence index
├── src/                       Shared library
│   ├── transhipment_detector.py  Multi-signal scorer (v0.4.2)
│   ├── reefer_watch.py           CM 10-09 reefer authorization check
│   ├── ais_monitor.py            AIS gap analysis
│   ├── gfw_client.py             Global Fishing Watch API wrapper
│   ├── vessel_db.py              Vessel registry loader / validator
│   └── notifier.py               Discord / Slack webhook dispatch
├── web/                       Next.js investigator UI
│   ├── app/[locale]/             App Router pages (en/fr)
│   ├── components/map/           MapLibre components
│   └── lib/krill-watch.ts        API client + type definitions
├── config/                    Static reference data
│   ├── krill_fleet.json           CCAMLR-licensed vessel database
│   ├── ccamlr_areas.geojson       Area 48 + MPA polygons
│   ├── ccamlr_iuu_vessels.json    NCP-IUU 2025/26 list (18 vessels)
│   ├── krill_operators.json       ARK members + affiliated reefers
│   ├── foc_flags.json             ITF Flags of Convenience
│   └── ofac_fishing_sanctions.json  OFAC Dec 2022 PRC-IUU designation
├── tests/                     pytest suite
├── scripts/                   Utilities (zone builder, fleet verifier, seed)
└── templates/                 Jinja2 HTML report templates
```

---

## Contributing

Open an issue or pull request. Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`). Before submitting: `npx tsc --noEmit` (in `web/`) and `python -m pytest tests/` must pass. The CI gate enforces both.

---

## License

[GPL-3.0](LICENSE)

## Author

Personal, independent project. Built by a supporter of [CPWF](https://www.paulwatsonfoundation.org/) and [Sea Shepherd](https://seashepherd.org/) in support of investigator pipelines like the ones they run (Krill Wars, anti-whaling, IUU exposure) — not officially affiliated with either organisation.
