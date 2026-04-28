# Investigator Playbook

Three worked examples for CPWF analysts using krill-watch.

> **Context**: These walkthroughs assume the local stack is running (`npm run dev`), giving you the triage dashboard at `http://localhost:3000/en` and the API at `http://localhost:8000`. The same pages work against a deployed instance — swap `localhost:3000` for the deployment URL.

---

## 1. Weekly fleet triage (Monday morning)

*Persona: Marie, CPWF analyst. She opens krill-watch at the start of the week to see what requires attention.*

You open `http://localhost:3000/en`. The home page is the triage dashboard. At the top you see the live status banner — green if the API is connected, amber if it is running on cached data only.

Below the banner, the **Active alerts** panel lists vessels with a CRITICAL or SUSPICIOUS severity badge, sorted by severity. Each card shows the vessel name, flag, current operator, and any CCAMLR zones it is inside. A red dot means CRITICAL (AIS gap inside an MPA or buffer, or a recent zone transition that triggered a severity escalation). Amber means SUSPICIOUS (flagged proximity or unusual loitering).

You spot **Antarctic Endurance** with a CRITICAL badge and the label `CCAMLR 48.1`. You click the card.

The vessel detail page opens. The left side fills with a MapLibre track showing the last 7 days of AIS positions as a line, with coloured event markers overlaid. You see a gap in the track — a segment where no positions were recorded for several hours. An orange marker at the start of the gap is labelled `ZONE_ENTERED · MPA-SOISS`.

On the right sidebar, the event log lists the same events in reverse-chronological order. You scroll down and see the ZONE_ENTERED event, the AIS_GAP_OPENED event, and then the AIS_SEEN event when the transponder reappeared. The gap duration and the entry time are both recorded.

You note the timestamp and coordinates. You switch the time window selector to `24h` to confirm the vessel is still inside the zone, or to `30d` to see if this is a recurring pattern.

You navigate to `http://localhost:3000/en/transhipments` to check whether any encounters involving Antarctic Endurance were scored in the same window. The transhipments page shows §1 (krill-priority operators). You look for an encounter row naming this vessel.

Based on what you find, you choose one of three conclusions:
- **Archive**: no anomaly, routine transit, no action.
- **Flag for pass-2**: AIS gap and zone entry warrant cross-checking against GFW Carrier Vessel Portal and, if the vessel had an Equasis-verified encounter partner, escalating to the transhipment deep-dive workflow below.
- **Escalate**: if the gap is inside an MPA, duration is significant, and a probable encounter partner is visible, you draft a briefing note and send to the legal or press team.

---

## 2. Encounter deep-dive

*Scenario: a transhipment event scored 0.78 appeared in §1 of the transhipments page. Marie wants to evaluate whether it is a genuine lead or a known-legitimate intra-fleet operation.*

You open `http://localhost:3000/en/transhipments`. The summary panel at the top shows the scan window (default: last 7 days), total encounters scanned, and counts by tier. In §1 you see an encounter row:

```
CRITICAL · 0.78   Antarctic Endurance × [unknown reefer]   2026-04-21 · CCAMLR 48.1 · 8.2 h
```

You click the expand arrow. The signal table opens, showing which of the six signals fired:

| Signal | Triggered | Weight |
|---|---|---|
| Reefer not on CM 10-09 authorized list | ✓ | +0.25 |
| AIS gap during encounter | ✓ | +0.20 |
| IUU list or sanctions hit | · | — |
| Outside authorized transhipment zone | ✓ | +0.15 |
| Flag of Convenience | ✓ | +0.05 |
| Duration > 6 h | ✓ | +0.05 |

Three signals are structural stubs (the authorized reefer list and zone polygons are not yet populated — the score is an upper bound). Two are real: the AIS gap and the duration. The FOC flag is genuine for the reefer's flag state.

The **Sources** section lists clickable links for each triggered signal. You open the CCAMLR NCP-IUU link and confirm the vessel is not on the 2025/26 IUU list. You open the GFW Carrier Vessel Portal URL (if linked) to see the encounter geometry and the partner vessel's identity.

You note the reefer's name and flag from the encounter record. You navigate to [Equasis Public](https://www.equasis.org/EquasisWeb/public/HomePage) and search by IMO number. You verify the ownership chain, the ISM manager, and whether the vessel appears on any public watchlist.

You return to the vessel detail page for Antarctic Endurance: `http://localhost:3000/en/vessels/antarctic_endurance?window=7d`. On the map you locate the segment where the AIS track is absent. You compare the start time of the gap against the encounter start time in the transhipments report. If they coincide within one hour, the gap is plausibly associated with the encounter.

You conclude:
- **Lead worth pursuing**: gap + FOC reefer + > 6 h + spatial anomaly. You escalate to dossier prep (workflow 3).
- **Likely false positive**: the gap is a known AISStream dead zone (a predictable coverage gap near South Georgia at high latitude); the reefer is an Aker fleet support vessel routinely operating in the area. You annotate and archive.

---

## 3. Dossier prep for an external partner

*Scenario: you have a confirmed lead — Antarctic Endurance × reefer IMO 9123456, 8-hour encounter, AIS gap, outside authorized area. You need to package this for an investigative journalist or legal partner.*

You run the transhipment review CLI to generate a fresh HTML report covering the last 30 days:

```bash
python main.py --mode transhipment-review --since 30d \
    --out output/transhipments_$(date +%Y-%m-%d)_30d.html
```

The file `output/transhipments_2026-04-28_30d.html` is self-contained — it embeds all CSS, uses no external resources, and opens in any browser or email client. You attach it to your partner communication.

For the specific vessel, you capture an export of the track evidence. You open the vessel detail page at the relevant time window and use your browser's print-to-PDF function to save the map view with the gap visible. You annotate the PDF with the AIS gap timestamps (available in the event log sidebar).

You compile the dossier package:
1. The HTML transhipment report (contains the scored encounter with signal table and source links).
2. The vessel detail PDF (shows the AIS gap on the map with timestamps).
3. A reference paragraph citing the relevant Conservation Measures: CM 10-04 (VMS — AIS gap obligation), CM 10-09 (transhipment notification, including Article 5 on authorized reefers), and the CCAMLR NCP-IUU vessel list URL.
4. An Equasis printout (PDF) for each vessel in the encounter pair.

You send the package with a clear header: **"Investigative lead — not for publication without independent verification."**

---

## What this tool is NOT

- **Not a live alerting system.** GFW encounter events arrive with approximately 7 days of publication delay. krill-watch is a weekly review tool, not a real-time alarm.
- **Not a source of judicial evidence.** Scores, AIS track visualizations, and encounter tables are investigative leads. Admissible evidence in legal or regulatory proceedings requires independently collected artefacts: photographs, manifests, witness testimony, satellite imagery from providers with documented chain of custody.
- **Not an automation of verdicts.** No encounter is CRITICAL without an analyst reviewing it. Every flagged result is a starting point for human investigation, not a conclusion.
- **Not comprehensive.** The authorized reefer list, OFAC vessel list, and transhipment zone polygons are stubs. Scores are upper bounds until those datasets are populated (see [`calibration.md`](calibration.md) § Re-calibration procedure).

The CPWF analyst is in the loop at every step.
