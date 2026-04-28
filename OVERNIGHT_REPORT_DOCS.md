# Overnight Docs Run — 2026-04-28

Branch: `docs/shippability-2026-04-28`

## What shipped

| Item | Status | Commit |
|---|---|---|
| `.github/workflows/ci.yml` — extended triggers (feat/\*\*, docs/\*\*, chore/\*\*), new `web` job (tsc + next build), ruff lint merged into python job | Done | `9f977f3` |
| `.github/dependabot.yml` — monthly pip + npm, weekly GHA security | Done | `9f977f3` |
| `scripts/seed_for_screenshots.py` — 3 fleet vessels × 24 h synthetic AIS, 2 vessel_events | Done | (this PR) |
| `tools/screenshot.mjs` — Playwright screenshot tool (Node ESM) | Done | (this PR) |
| `README.md` — full rewrite: correct repo URL, accurate feature list, stack section, status table, project tree, transhipment review section, links to calibration and playbook | Done | (this PR) |
| `INVESTIGATOR_PLAYBOOK.md` — three walkthroughs: weekly triage, encounter deep-dive, dossier prep | Done | (this PR) |

## Skipped

| Item | Reason |
|---|---|
| **Phase 2: screenshots** (`docs/screenshots/`) | Playwright Chromium download failed — no outbound network access in this environment. `tools/screenshot.mjs` is written and ready; run `npx playwright install chromium && node tools/screenshot.mjs --url http://localhost:3000/en --out docs/screenshots/01-triage-dashboard.png` once network is available. README is written without embedded screenshots. |

## Blockers / known issues

1. **5 failing tests in `tests/test_notifier.py`** (pre-existing, unrelated to this branch).  
   Root cause: `time.monotonic()` is ~165 s in this sandbox environment, which is below `COOLDOWN_S = 600`. `_LAST_FIRED` initializes missing keys to `0.0`, so `monotonic() - 0.0 < 600` incorrectly triggers the cooldown for brand-new keys on fresh environments. Fix: change `_LAST_FIRED.get(key, 0.0)` to `_LAST_FIRED.get(key, -COOLDOWN_S * 2)` in `src/notifier.py`. Out of scope for this docs branch.

2. **CI badge URL** — currently points to `breaching/krill-watch`. Verify the GitHub org/user matches the final remote before merging.

## What's still TODO post-merge

- Populate `config/ccamlr_transhipment_authorized.json` with the CM 10-09 authorized reefer list (currently empty stub — scores are upper bounds).
- Populate `config/ofac_fishing_sanctions.json` with the 157 PRC-flagged vessel IMOs from the 2022-12-09 OFAC designation.
- Add `transhipment_authorized` zone polygons to `config/ccamlr_areas.geojson`.
- Pass-2 real-world calibration on GFW Carrier Vessel Portal (cases 6–8 in calibration.md).
- RPi / offline vessel mode hardware integration.
- Take screenshots once network access is available and add them to README.
- Fix `test_notifier.py` timing bug in `src/notifier.py`.
