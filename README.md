# 🦐 krill-watch

[![CI](https://github.com/dubusalexispro/krill-watch/actions/workflows/ci.yml/badge.svg)](https://github.com/dubusalexispro/krill-watch/actions/workflows/ci.yml)

> **Two-piece campaign toolkit for the Captain Paul Watson Foundation Krill Wars campaign.**
> – `krill-watch` — maritime OSINT dashboard tracking the Antarctic krill fishing fleet
> – [`web/`](web/) — `krill-free`, the public-facing companion site that turns evidence into one-click consumer pressure on the brands downstream

`krill-watch` aggregates public AIS, fishing-event, and registry data to produce an interactive map and structured evidence reports on every CCAMLR-licensed krill fishing vessel operating in the Southern Ocean. AIS gaps inside protected waters — a leading indicator of illegal or unreported fishing — are flagged automatically.

The same logic is designed to run **offline on a Raspberry Pi + RTL-SDR** for direct RF AIS capture from a campaign vessel at sea (see *On-vessel version* below).

The companion site under [`web/`](web/) (deployed as **krill-free.org**) is a Next.js campaign hub that exposes the brands and decision-makers benefiting from this fleet, and lets the public send pre-written messages to named executives in two clicks. See [`web/README.md`](web/README.md).

---

## Why this exists

The Antarctic krill (*Euphausia superba*) is the keystone species of the Southern Ocean food web — penguins, whales, seals, and seabirds all depend on it. In recent years industrial krill trawlers have intensified operations near penguin colonies on the Antarctic Peninsula, with documented cases of vessels switching off AIS transponders inside marine buffer zones.

In March 2026, CPWF's vessel *Bandero* confronted the Norwegian super-trawler *Antarctic Endurance* and later struck *Antarctic Sea* on 31 March. The campaign continues — and these vessels are tracked here.

---

## What it does

- **Hosted live dashboard** — single FastAPI service exposing an interactive map at a stable URL (intended target: a CCAMLR-shareable `https://...` link). Runs on a 256–512 MB VM (Fly.io free tier or similar).
- **Live AIS** — subscribes to AISStream.io's free WebSocket feed for the MMSIs of the licensed fleet. Positions land in DuckDB without ever hitting a paid API.
- **GFW enrichment without rate-limit blowups** — Global Fishing Watch profiles (gaps, fishing hours, encounters, loitering) are refreshed in a background task every 6 h and served from a local cache, so the UI never makes a GFW call on the request path.
- **Zone-transition event log** — every time a vessel enters or leaves a CCAMLR Subarea, MPA, or penguin buffer, an event is recorded with a timestamp; visible in the dashboard's *Event log* tab and queryable via the API.
- **Tabbed vessel detail** — Identity / Activity / Alerts / Event log, all powered by the same JSON the API serves.
- **Dark + satellite basemaps** — toggleable Esri World Imagery (free, no key) underneath a dark CARTO label layer; lat/lon graticule and 24 h vessel tracks are independent toggles.
- **Live event ticker via SSE** — the dashboard subscribes to `/api/stream` (Server-Sent Events) and reflects zone entries, severity escalations, and new positions in real time without polling. CRITICAL events also fan out to optional Discord / Slack webhooks (with cooldown dedup).
- **Standalone export still works** — `python main.py --mode full` keeps producing the static `output/dashboard.html`, the GeoJSON, and the per-vessel evidence reports for offline distribution.

---

## Transhipment Review (livrable principal CPWF)

Weekly multi-signal review of suspect transhipments in the CCAMLR Convention Area. Designed for the Captain Paul Watson Foundation analyst pipeline — produces a self-contained HTML report that can be forwarded as an email attachment, printed on A4, or published as evidence alongside an investigation.

> **⚠ This report produces investigative leads, not judicial evidence.** Every flagged encounter requires further investigation before any public action. Scoring follows CCAMLR Conservation Measures 10-04 / 10-06 / 10-07 / 10-09 — see [`calibration.md`](calibration.md) for weight justifications.

```bash
python main.py --mode transhipment-review --since 7d --out output/transhipments_2026-W17.html
```

**What the scorer does** — for every GFW encounter event in the window:
1. Filters to encounters inside the CCAMLR Convention Area lasting ≥ 2 h
2. Evaluates six aggravating signals (reefer not on CM 10-09 list, AIS gap, IUU/sanctions hit, outside authorised zone, FOC flag, > 6 h duration)
3. Sums weighted hits into a 0.00–0.90 score → tier (NORMAL / FLAGGED ≥ 0.50 / CRITICAL ≥ 0.75)
4. Renders a three-section HTML report: §1 krill operators (priority), §2 broader CCAMLR Area, §3 below-threshold transparency table

**Sources used and refresh cadence**:
- [`config/ccamlr_iuu_vessels.json`](config/ccamlr_iuu_vessels.json) — CCAMLR NCP-IUU 2025/26 list, 18 vessels (refresh annually after CCAMLR meeting, typically November)
- [`config/krill_operators.json`](config/krill_operators.json) — ARK members + key affiliated reefers (refresh annually)
- [`config/foc_flags.json`](config/foc_flags.json) — ITF Flags of Convenience (refresh annually)
- [`config/ofac_fishing_sanctions.json`](config/ofac_fishing_sanctions.json) — OFAC Dec 2022 PRC fishing-IUU designation (vessel IMOs pending — see file metadata)
- [`config/ccamlr_transhipment_authorized.json`](config/ccamlr_transhipment_authorized.json) — CM 10-09 authorised reefer list (stub — to be populated; report displays a warning banner until then)
- GFW encounter events API v3 (refreshed daily, ~7-day publication delay)

**Honest limitations**:
- GFW encounter events arrive with ~7 days of delay — this is a weekly *review*, not a live alerting system.
- A score 0.78 is not legally admissible; it's an investigative signal. Admissible evidence requires additional artefacts (photos, manifests, testimony) collected separately.
- The Aker BioMarine fleet operates routinely as catcher × reefer pairs; intra-Aker encounters are common and legitimate. The detector flags them at low scores and annotates them as intra-fleet.
- Some datasets are stubbed (CM 10-09 authorised reefer list; full 157-vessel OFAC scope) — scores are upper bounds until they are populated. See [`calibration.md`](calibration.md) for the re-calibration procedure.

**Reference papers**:
- ASOC 2022 — *Closing the gaps in CCAMLR's oversight of at-sea transhipments in the Convention Area* — <https://www.asoc.org/wp-content/uploads/2022/02/Closing-the-gaps-in-CCAMLRs-oversight-of-at-sea-transhipments-in-the-Convention-Area.pdf>
- ASOC 2022 — *Enhancing CCAMLR's compliance regime* — <https://www.asoc.org/wp-content/uploads/2022/05/Enhancing-CCAMLRs-compliance-regime.pdf>

---

## Setup

### Requirements
- Python 3.11+ and Node 20+ (for the `web/` campaign site)
- Free API keys: [Global Fishing Watch](https://globalfishingwatch.org/our-apis/tokens) and [AISStream.io](https://aisstream.io)

### One-command launch (OSINT API + campaign site, both at once)

```bash
git clone https://github.com/<your-handle>/krill-watch.git
cd krill-watch
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
npm run setup        # pip install + npm install (root + web/)
cp .env.example .env # fill in GFW_API_KEY etc.

npm run dev          # ← that's the one
```

This boots:
- `[api]` Python OSINT on http://127.0.0.1:8000 (FastAPI + AISStream worker)
- `[web]` Next.js campaign site on http://localhost:3000 — already wired to read `/api/stats` from the API box, so the LIVE banner lights up automatically

`Ctrl-C` once stops both. Need just one half? `npm run dev:api` or `npm run dev:web-only`.

### Manual / classic launch

```bash
# Once: install the live-mode deps
pip install -r requirements-core.txt
cp .env.example .env   # set GFW_API_KEY and (optional) AISSTREAM_API_KEY

# Boot the service:
python -m uvicorn server.app:app --host 127.0.0.1 --port 8000 --reload
```

Then open <http://127.0.0.1:8000>. The page subscribes to a Server-Sent
Events stream (`/api/stream`) and updates incrementally as the AIS worker
publishes new positions, zone transitions, and severity changes.

Useful environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `GFW_API_KEY` | — | Required for the periodic profile refresh |
| `AISSTREAM_API_KEY` | — | Required for the live AIS feed; if missing, the dashboard runs on cached data only |
| `GFW_REFRESH_HOURS` | `6` | Interval for refreshing GFW-derived profiles |
| `DISCORD_WEBHOOK_URL` | — | Optional — live CRITICAL events (MPA entry, severity escalation) post here |
| `SLACK_WEBHOOK_URL` | — | Same as above for Slack |
| `DISABLE_WORKERS` | unset | Set to `1` to run the API only (useful for frontend dev) |
| `LOG_LEVEL` | `INFO` | Standard Python logging level |

### Live API endpoints

| Path | Description |
|---|---|
| `GET /api/health` | Liveness probe |
| `GET /api/zones` | CCAMLR / MPA polygons (GeoJSON FeatureCollection) |
| `GET /api/vessels` | Roster + last status for every vessel |
| `GET /api/vessels/{slug}` | Identity + profile + recent events |
| `GET /api/vessels/{slug}/track` | Recent AIS track points (`?hours=24`) |
| `GET /api/positions/live` | Latest position per MMSI in window (`?hours=24`) |
| `GET /api/events` | Status-change log (`?vessel=...&type=...&limit=...`) |
| `GET /api/stats` | Headline counters: by-severity, in-MPA, in-buffer, last seen |
| `GET /api/stream` | Server-Sent Events: `position` / `event` / `vessel` updates |

### Run — static one-shot exports
```bash
# Full pipeline: fetch + dashboard.html + per-vessel reports
python main.py --mode full

# Map only (uses cached data)
python main.py --mode map

# Single vessel report
python main.py --mode report --vessel "Antarctic Sea"

# Print current alerts to console
python main.py --mode alerts

# Continuous polling with optional Discord/Slack webhook
python main.py --mode watch --interval 6h
```

The static `output/dashboard.html` is fully self-contained and opens in any browser without a server.

### Deploy

`Dockerfile` and `fly.toml` are included for one-command deploy on Fly.io's free tier:

```bash
fly launch --no-deploy --copy-config
fly volumes create krill_data --size 1 --region cdg
fly secrets set GFW_API_KEY=... AISSTREAM_API_KEY=...
fly deploy
```

The DuckDB file is persisted on a Fly volume mounted at `/app/data`, so positions and event history survive restarts. The same Docker image runs anywhere — Render, Railway, a VPS — by replacing `fly.toml` with the equivalent platform config.

---

## How this helps campaigns

AIS gaps inside or near CCAMLR Marine Protected Areas are admissible evidence in IUU (illegal, unreported, unregulated) fishing investigations. Each vessel report produced by `krill-watch` includes:

- A timestamped, sourced gap log with start/end coordinates and durations.
- Cross-references against CCAMLR-authorized vessel lists.
- Risk indicators (encounters, loitering, fishing inside MPA buffers).
- A footer citing Global Fishing Watch, AISStream, IMO GISIS, and CCAMLR.

These reports are designed to be forwarded to investigative journalists (Bloomberg, The Guardian, ICIJ), to flag-state authorities, or to support legal complaints filed against operators.

## Companion site — `web/` (krill-free)

The [`web/`](web/) directory holds the campaign companion site, deployed at **krill-free.org**. Where `krill-watch` is built for journalists and investigators tracking the fleet, `krill-free` turns that evidence into one-click consumer pressure on the brands and retailers downstream — Aker BioMarine, MegaRed (Reckitt), Kirkland (Costco), Carrefour, Tesco, BioMar, Skretting, Bakkafrost-fed retailers and more.

The two parts cross-link bidirectionally:

- `krill-watch` evidence reports footer points to `krill-free` (action layer).
- `krill-watch` dashboard statusbar links to `krill-free`.
- `krill-free` displays live fleet status by reading the public `krill-watch` API (`/api/stats`, `/api/vessels`) when configured with `NEXT_PUBLIC_KRILL_WATCH_API` — falls back to static seed data if absent.

Run the campaign site:

```bash
cd web
npm install
npm run dev    # http://localhost:3000
```

See [`web/README.md`](web/README.md) for the full data model, contribution workflow and deploy instructions.

---

## On-vessel version

The same modules can run **offline on a Raspberry Pi 4/5 with an RTL-SDR dongle** (using [`AIS-catcher`](https://github.com/jvde-github/AIS-catcher) as the receiver). This produces real-time AIS capture from the bridge of a campaign vessel — independent of any internet feed, with sub-100km direct RF range. The same gap-detection logic flags nearby vessels going dark in real time, audible via console alerts.

A dedicated `on-vessel/` profile and bill of materials will be published in a follow-up.

---

## Data sources

| Source | Used for | Auth |
|---|---|---|
| [Global Fishing Watch API](https://globalfishingwatch.org/our-apis/) | Historical AIS gaps, fishing events, encounters | API token |
| [AISStream.io](https://aisstream.io) | Real-time AIS WebSocket | API key |
| [CCAMLR data portal](https://data.ccamlr.org) | Area 48 boundaries, MPAs, authorized vessel list | None |
| [IMO GISIS](https://gisis.imo.org) | Registry / ownership cross-check | Free account |

---

## Project structure

```
krill-watch/
├── main.py                     # CLI entry point (one-shot exports)
├── server/                     # Live FastAPI dashboard
│   ├── app.py                  #   routes + lifespan (workers)
│   ├── store.py                #   DuckDB persistence
│   ├── workers.py              #   AISStream + GFW background tasks
│   └── zones.py                #   shapely geofence index
├── frontend/                   # Static SPA served by the FastAPI app
│   ├── index.html
│   ├── style.css
│   └── app.js                  #   MapLibre + tabs + polling
├── config/
│   ├── krill_fleet.json        # CCAMLR-licensed vessel database
│   └── ccamlr_areas.geojson    # Area 48 + MPA polygons
├── src/                        # Shared library used by both modes
│   ├── gfw_client.py           # Global Fishing Watch API wrapper
│   ├── aisstream_client.py     # AISStream.io WebSocket client
│   ├── vessel_db.py            # Vessel database loader/validator
│   ├── ais_monitor.py          # AIS gap analysis
│   ├── osint_profiler.py       # Per-vessel OSINT card builder
│   ├── map_builder.py          # Static MapLibre dashboard generator
│   ├── report_generator.py     # HTML/PDF evidence reports
│   └── notifier.py             # Discord/Slack webhooks
├── data/
│   ├── cache/                  # GFW response cache
│   ├── profiles/               # Per-vessel OSINT JSON
│   └── krill_watch.duckdb      # Live DB (positions + events + status)
├── Dockerfile                  # Multi-arch container for deploy
├── fly.toml                    # Fly.io deploy config
└── output/
    ├── dashboard.html          # Static one-shot export
    ├── krill_fleet.geojson     # Export for QGIS / journalists
    └── reports/                # Per-vessel HTML + PDF reports
```

---

## License

[GPL-3.0](LICENSE) — same family as the AIS-catcher / OpenCPN ecosystem.

## Author

Built as part of a [CPWF](https://www.paulwatsonfoundation.org/) volunteer application. Contributions welcome — open an issue or PR.
