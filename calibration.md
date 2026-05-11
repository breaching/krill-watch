# Transhipment detector - calibration record (v0.4.2)

This document freezes the calibration of [`src/transhipment_detector.py`](src/transhipment_detector.py) at version **v0.4.2** (2026-04-28). It is the contract between the scorer's output and the analyst's expectations: any future weight change MUST update both this file and the test suite [`tests/test_transhipment_detector.py`](tests/test_transhipment_detector.py).

## Method

For each public CCAMLR-IUU case (or synthetic case mirroring a real pattern), we run the encounter through the scorer and compare the produced score to the severity expected by domain knowledge. Where they diverge, we adjust the weights - but only after documenting *why*. Weights must always be defensible against a Conservation Measure or a public source.

The scorer never sees the calibration set during scoring - every weight is hard-coded in `transhipment_detector.py`. This file is the audit trail for those choices.

## Weights frozen at v0.4.2

| Signal id                  | Weight | Justification                                                                                              |
|----------------------------|-------:|------------------------------------------------------------------------------------------------------------|
| `reefer_not_authorized`    |  0.25  | Strongest available signal - codes a direct procedural failure under CM 10-09 (transhipment notification). |
| `ais_gap`                  |  0.20  | Coherent with the philosophy of CM 10-04 (VMS) - a vessel going dark during a transhipment is a flag.      |
| `iuu_or_sanctioned`        |  0.20  | CM 10-06 / 10-07 / OFAC SDN. Identity presumption, slightly below the procedural failure (0.25).           |
| `outside_authorized_zone`  |  0.15  | Spatial dimension of CM 10-09 - transhipment outside CCAMLR-authorised zones is a procedural anomaly.      |
| `foc_flag`                 |  0.05  | Low because most legitimate world reefers fly Panama / Liberia / Bahamas. Higher weight would over-flag.  |
| `duration_long`            |  0.05  | Marginal - long encounters can also reflect heavy weather, thorough loading, or routine maintenance.       |

Maximum reachable score: 0.90. **Tier thresholds**: `score >= 0.50` → FLAGGED; `score >= 0.75` → CRITICAL.

## Validation cases

> **Status legend**: ✓ aligned (scorer output matches expected tier) · ✗ misaligned (requires investigation or weight change) · ☐ pending (data not yet collected to evaluate).

| # | Case                                              | Vessel(s)                                                                | Period       | Expected tier | Stub-state score | Authorised-list-populated score | Status |
|---|---------------------------------------------------|--------------------------------------------------------------------------|--------------|---------------|------------------|----------------------------------|--------|
| 1 | Cobija (NCP-IUU 2023) × unknown reefer + AIS gap  | Cobija (IMO 7330399, NCP-IUU since 2023) × generic reefer flag Panama    | 2026-04 (test fixture) | CRITICAL      | 0.90 (cap)       | 0.90 (cap)                       | ✓ - `test_cobija_with_ais_gap_critical` |
| 2 | Cobija × unknown reefer (no AIS gap)              | Cobija × generic reefer Panama                                           | 2026-04 (test fixture) | FLAGGED       | 0.70             | 0.70                             | ✓ - `test_cobija_iuu_critical`          |
| 3 | Aker intra-fleet (Antarctic Endurance × Tukuma)   | Antarctic Endurance (IMO 9827891) × Tukuma Arctica (IMO 9822867), both Aker BioMarine | 2026-04 (test fixture) | NORMAL        | 0.40             | 0.15                             | ✓ - `test_aker_intra_fleet_*`           |
| 4 | Synthetic CRITICAL - all six signals firing       | STS-50 (IMO 8514772) × bad-actor reefer Liberia, AIS gap, > 6 h, in 48.x | 2026-04 (test fixture) | CRITICAL      | 0.90 (cap)       | 0.90 (cap)                       | ✓ - `test_synthetic_critical_all_signals` |
| 5 | Polar-night context note                          | encounter at -65° lat, June, 22:00 UTC                                   | 2026-06 (test fixture) | (note only)   | n/a              | n/a                              | ✓ - `test_polar_night_note_present`     |
| 6 | Laskaridis Taganrogsky Zaliv                      | Greenpeace 2020 case study                                               | 2017-2019    | FLAGGED       | TBD              | TBD                              | ☐ - IMO not yet resolved via Equasis    |
| 7 | Nika unauthorised fishing (NCP-IUU 2020)          | Nika (IMO 8808654)                                                       | 2019-06      | FLAGGED+      | TBD              | TBD                              | ☐ - encounter event not yet identified  |
| 8 | STS-50 alias-shifting (NCP-IUU 2016)              | STS-50 (IMO 8514772, 8 successive aliases)                               | 2016         | CRITICAL      | TBD              | TBD                              | ☐ - pre-dates GFW v3 dataset coverage    |

The synthetic / fixture-based cases (1-5) are exercised on every test run and pin down the scorer's behaviour. The real-world cases (6-8) require interactive work on the GFW Carrier Vessel Portal and are part of the **pass-2 calibration** outlined below.

## Known limitations of v0.4.2

1. **Stub state for `config/ccamlr_transhipment_authorized.json`** - the authorised reefer list is empty. The `reefer_not_authorized` signal therefore fires for *every* encounter by default, with an explicit warning banner in the rendered HTML report. Effective scores in this state are **upper bounds**.
2. **Stub state for `config/ofac_fishing_sanctions.json`** - only the named entities (Pingtan, Dalian Ocean Fishing) are listed; the 157 PRC-flagged vessels from the 2022-12-09 designation are not yet extracted. Effective coverage of `iuu_or_sanctioned` for those vessels is partial - only the operator-pattern fallback (`fuzhou honglong`) catches them via name match.
3. **No CCAMLR-authorised transhipment zone polygons** - `config/ccamlr_areas.geojson` has no feature with `category = transhipment_authorized`. The `outside_authorized_zone` signal therefore triggers by default. Once these polygons are added, the signal becomes meaningful.
4. **Real-world calibration is partial** - only 5 of the 8 cases above are exercised. The other 3 require interactive lookups in the GFW Carrier Portal, ICIJ Outlaw Ocean datasets, and ASOC observer reports.
5. **No automated Equasis cross-check** - the IMO list in `config/ccamlr_iuu_vessels.json` was transcribed from the concept doc and CCAMLR public list; it has not been verified vessel-by-vessel against Equasis Public.

## Re-calibration procedure

When weights change, the version bumps from `v0.4.2` to `v0.5.0` (or higher). Steps:

1. **Populate `config/ccamlr_transhipment_authorized.json`** with the CM 10-09 authorised reefer list. After this, expected scores for legitimate Aker × Aker encounters drop from 0.40 to ~0.15 (case 3 above).
2. **Populate `config/ofac_fishing_sanctions.json`** with the 157 vessel IMOs. After this, the `iuu_or_sanctioned` signal triggers automatically on PRC-flagged vessels in the OFAC scope (case 7-style scenarios).
3. **Add `transhipment_authorized` polygons to `config/ccamlr_areas.geojson`** with the appropriate `properties.category` field. After this, the `outside_authorized_zone` signal becomes a real spatial check.
4. **Run `pytest tests/test_transhipment_detector.py -v`** - `test_aker_intra_fleet_with_authorized_list` already exercises the post-stub state and should keep passing as a regression guard.
5. **Pass-2 calibration** on the GFW Carrier Vessel Portal: identify 5-10 real encounters from cases 6-8, verify IMOs via Equasis, run them through the scorer, and confirm tier alignment. Add each as a row to the table above.
6. If a weight needs adjusting (rare - the v0.4.2 weights are derived directly from the Conservation Measure hierarchy), document the change here with a rationale before editing `transhipment_detector.py`.
7. Bump `CALIBRATION_VERSION` in `transhipment_detector.py` and update the calibration version line in this file.

## Sources of ground truth

- **CCAMLR NCP-IUU vessel list 2025/26** - <https://www.ccamlr.org/en/compliance/non-contracting-party-iuu-vessel-list> (fetched 2026-04-28, [config/ccamlr_iuu_vessels.json](config/ccamlr_iuu_vessels.json)).
- **CCAMLR CP-IUU vessel list** - <https://www.ccamlr.org/en/compliance/contracting-party-iuu-vessel-list> (pending integration into the same file).
- **OFAC SDN list** - <https://www.treasury.gov/ofac/downloads/sdn.csv> (refresh via `scripts/refresh_watchlists.py`).
- **OFAC press release JY1154** - <https://home.treasury.gov/news/press-releases/jy1154> (the 2022-12-09 fishing-IUU designation, [config/ofac_fishing_sanctions.json](config/ofac_fishing_sanctions.json)).
- **ITF Flags of Convenience** - <https://www.itfglobal.org/en/sector/seafarers/flags-of-convenience> (fetched 2026-04-28, [config/foc_flags.json](config/foc_flags.json)).
- **CM 10-04 (VMS)** - <https://cm.ccamlr.org/en/measure-10-04-2022>.
- **CM 10-06 / 10-07 (CP-IUU / NCP-IUU)** - <https://cm.ccamlr.org/en/measure-10-07-2016>.
- **CM 10-09 (transhipment notification)** - <https://cm.ccamlr.org/en/measure-10-09-2022>.
- **ASOC 2022 - *Closing the gaps in CCAMLR's oversight of at-sea transhipments in the Convention Area*** - <https://www.asoc.org/wp-content/uploads/2022/02/Closing-the-gaps-in-CCAMLRs-oversight-of-at-sea-transhipments-in-the-Convention-Area.pdf>.
- **ARK krill operator roster** - <https://www.ark-krill.org/about-us> (fetched 2026-04-28, [config/krill_operators.json](config/krill_operators.json)).

## Last review

- Date: **2026-04-28**
- By: project author
- Calibration version: **v0.4.2** (frozen)
- Next review: after any of (a) populating one of the stub datasets, (b) pass-2 calibration on real GFW Carrier Portal data, (c) annual CCAMLR meeting (typically November).
