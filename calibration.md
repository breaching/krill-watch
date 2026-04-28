# Transhipment Detector — Calibration Notes

**CALIBRATION_VERSION:** v0.4.2  
**Date:** 2026-04-28  
**Module:** `src/transhipment_detector.py`

## Validation Table

| Test case | Dataset | Status | Notes |
|---|---|---|---|
| Aker intra-fleet reefer detection (Tukuma Arctica) | `reefer_watchlist.json` | **PASSING** | IMO 9822867 → `CONFIRMED_WATCHLIST`; name-only match also works for Antarctic Provider |
| OFAC cross-check | `ofac_fishing_sanctions.json` | **STUB** | `vessels: []` — sdn.xml returned HTTP 403 in sandbox; see fetch_status |
| CM 10-09 authorized list | `ccamlr_transhipment_authorized.json` | **STUB** | `reefers: []` — CCAMLR member-restricted; see fetch_status |
| Undeclared reefer detection | (any IMO not on watchlist) | **FUNCTIONAL** | Returns `UNDECLARED` signal correctly |
| OFAC escalation logic | unit test with synthetic fixture | **PASSING** | `OFAC_SANCTIONED` overrides watchlist when dataset populated |
| `AUTHORIZED_CM1009` upgrade | unit test with synthetic fixture | **PASSING** | Both reefer + authorized match → `AUTHORIZED_CM1009` |

## Signal Priority (highest → lowest)

1. `OFAC_SANCTIONED` — counterparty matches OFAC SDN vessel (GLOMAG / IUU program)
2. `AUTHORIZED_CM1009` — on both reefer watchlist AND CM 10-09 authorized list
3. `CONFIRMED_WATCHLIST` — on curated reefer watchlist only (CM 10-09 status unknown)
4. `UNDECLARED` — identity available, not matched on any list
5. `INSUFFICIENT_DATA` — no counterparty identity provided

## Blocked Dataset Fetch Attempts (2026-04-28)

### OFAC SDN List

All attempts returned HTTP 403 or ECONNREFUSED from the sandbox environment:

- `https://www.treasury.gov/ofac/downloads/sdn.xml` → 403
- `https://www.treasury.gov/ofac/downloads/sdn_advanced.xml` → 403
- `https://sanctionslistsearch.ofac.treas.gov` → ECONNREFUSED
- `https://home.treasury.gov/news/press-releases/jy1154` → 403
- `https://ofac.treasury.gov/recent-actions/20221209` → 403

**Manual population path:** Download `sdn.xml` locally, filter `sdnType='Vessel'` with
`program='GLOMAG'` or `designationDate='12/9/2022'`, run `scripts/populate_ofac.py`
(to be written). Cross-check extracted IMOs against GFW vessel identity dataset before
committing.

**Target batch:** December 2022 GLOMAG designations (press release JY1154) — IUU fishing
vessels operating in the South Atlantic / Antarctic.

### CCAMLR CM 10-09 Authorized Transhipment Vessels

All attempts returned HTTP 403:

- `https://www.ccamlr.org/en/compliance/transhipment-notifications` → 403
- `https://data.ccamlr.org` → 403

**Manual population path:** CCAMLR member-state portal access required, or submit a
data request to the CCAMLR Secretariat. The curated `reefer_watchlist.json` contains
Aker BioMarine's declared reefers (Tukuma Arctica, Antarctic Provider) which cross-reference
CM 10-09 notifications and can serve as a partial proxy.

## Why CALIBRATION_VERSION stays at v0.4.2

Both external dataset integrations (OFAC, CM 10-09) remain empty stubs due to network
restrictions in the sandbox environment. A version bump to v0.5.0 is reserved for the
first commit that populates at least one real vessel record in either dataset. Until then,
the detector operates on the curated `reefer_watchlist.json` only, which is sufficient
for the Aker intra-fleet evidence stream.

## Test Coverage

Run from repo root:

```
python -m pytest tests/test_transhipment_detector.py -v
```

11 tests cover:
- Stub-state behaviour (empty OFAC + empty CM 10-09)
- Fully populated CM 10-09 list (synthetic fixture)
- OFAC escalation (synthetic fixture)
- Name-only matching (Antarctic Provider, no IMO)
- Case-insensitive normalisation
- Integration tests against actual config files
