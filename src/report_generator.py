"""Generate per-vessel evidence reports (HTML + optional PDF).

Each report is a self-contained HTML document designed to be readable in a
browser, printable, and forwardable to journalists / legal teams. PDF rendering
uses WeasyPrint when available; otherwise the HTML alone is produced.
"""
from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from jinja2 import Template

logger = logging.getLogger(__name__)


REPORT_TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>krill-watch — Evidence Report — {{ ident.name }}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Helvetica Neue", Arial, sans-serif; color: #1a1f2c; max-width: 880px; margin: 24px auto; padding: 0 24px; line-height: 1.45; font-size: 13px; }
  h1 { font-size: 22px; margin: 0 0 4px; letter-spacing: -0.3px; }
  h2 { font-size: 15px; margin: 26px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #d6dde7; letter-spacing: 0.3px; text-transform: uppercase; color: #2a3445; }
  .header { border-bottom: 2px solid #1a1f2c; padding-bottom: 12px; margin-bottom: 16px; }
  .header .meta { color: #5b6678; font-size: 11px; margin-top: 4px; }
  .pill { display: inline-block; padding: 2px 8px; border-radius: 3px; font-size: 10px; font-weight: 700; letter-spacing: 0.6px; color: #fff; vertical-align: 2px; }
  .pill.CRITICAL  { background: #d73649; }
  .pill.SUSPICIOUS{ background: #d68f1c; }
  .pill.NORMAL    { background: #2b9952; }
  .pill.CPWF      { background: #0099c2; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 18px; }
  .grid .k { color: #5b6678; }
  .grid .v { font-weight: 500; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e3e8ef; }
  th { background: #f5f7fa; font-weight: 600; color: #2a3445; }
  tr.CRITICAL td:first-child   { border-left: 3px solid #d73649; }
  tr.SUSPICIOUS td:first-child { border-left: 3px solid #d68f1c; }
  tr.NORMAL td:first-child     { border-left: 3px solid #2b9952; }
  .indicators { padding-left: 18px; }
  .indicators li { margin: 2px 0; }
  .narrative { background: #f5f7fa; border-left: 3px solid #2a3445; padding: 10px 14px; font-size: 12.5px; }
  .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #d6dde7; color: #5b6678; font-size: 10.5px; line-height: 1.5; }
  .footer strong { color: #1a1f2c; }
  code { background: #eef1f5; padding: 1px 4px; border-radius: 3px; font-size: 11px; }
</style>
</head>
<body>

<div class="header">
  <h1>{{ ident.name }} <span class="pill {{ severity }}">{{ severity }}</span></h1>
  <div class="meta">
    Evidence report &middot; krill-watch v{{ version }} &middot;
    Generated {{ generated_at }} &middot; Lookback {{ lookback.days }} days
  </div>
</div>

<h2>1 · Vessel identity</h2>
<div class="grid">
  <div class="k">Name</div>          <div class="v">{{ ident.name }}</div>
  <div class="k">IMO</div>           <div class="v">{{ ident.imo or '—' }}</div>
  <div class="k">MMSI</div>          <div class="v">{{ ident.mmsi or '—' }}</div>
  <div class="k">Flag state</div>    <div class="v">{{ ident.flag }}</div>
  <div class="k">Operator</div>      <div class="v">{{ ident.operator }}</div>
  <div class="k">Owner of record</div><div class="v">{{ ident.registered_owner or '—' }}</div>
  <div class="k">Type</div>          <div class="v">{{ ident.vessel_type or '—' }}</div>
  <div class="k">Length</div>        <div class="v">{{ ident.length_m or '—' }} m</div>
  <div class="k">Built</div>         <div class="v">{{ ident.built or '—' }}</div>
  <div class="k">Status</div>        <div class="v">{{ ident.status }}</div>
</div>
{% if ident.notes %}<p style="margin-top:10px"><em>{{ ident.notes }}</em></p>{% endif %}

<h2>2 · AIS gap log ({{ alerts|length }} events)</h2>
{% if alerts %}
<table>
  <thead>
    <tr><th>Severity</th><th>Start (UTC)</th><th>End (UTC)</th><th>Duration (h)</th><th>Start coord</th><th>End coord</th><th>Zones</th></tr>
  </thead>
  <tbody>
    {% for a in alerts %}
    <tr class="{{ a.severity }}">
      <td><span class="pill {{ a.severity }}">{{ a.severity }}</span></td>
      <td>{{ a.start[:19].replace('T', ' ') }}</td>
      <td>{{ a.end[:19].replace('T', ' ') }}</td>
      <td>{{ a.duration_hours }}</td>
      <td>{{ '%.3f, %.3f'|format(a.start_lat, a.start_lon) if a.start_lat is not none else '—' }}</td>
      <td>{{ '%.3f, %.3f'|format(a.end_lat, a.end_lon) if a.end_lat is not none else '—' }}</td>
      <td>{{ a.zones_entered|join(', ') or '—' }}</td>
    </tr>
    {% endfor %}
  </tbody>
</table>
{% else %}
<p>No AIS gap events detected in the lookback window.</p>
{% endif %}

<h2>3 · Fishing activity</h2>
<div class="grid">
  <div class="k">Total fishing hours</div><div class="v">{{ activity.fishing_hours }}</div>
  <div class="k">Encounters</div>         <div class="v">{{ activity.encounter_count }}</div>
  <div class="k">Loitering events</div>   <div class="v">{{ activity.loitering_count }}</div>
  <div class="k">Last known position</div><div class="v">
    {% if activity.last_position %}
      {{ '%.4f, %.4f'|format(activity.last_position.lat, activity.last_position.lon) }}
      &middot; {{ activity.last_position.ts[:19].replace('T', ' ') }} UTC
    {% else %} — {% endif %}
  </div>
</div>

<h2>4 · Risk assessment</h2>
<div class="narrative">{{ narrative }}</div>
{% if risk.indicators %}
<ul class="indicators">
  {% for ind in risk.indicators %}<li><code>{{ ind }}</code></li>{% endfor %}
</ul>
{% endif %}

<div class="footer">
  <strong>Sources.</strong> Global Fishing Watch (gateway.api.globalfishingwatch.org/v3) &middot;
  AISStream.io live feed &middot; CCAMLR data portal (data.ccamlr.org) &middot; IMO GISIS.
  <br><br>
  <strong>Legal notice.</strong> This report is generated automatically from public AIS and registry data.
  AIS gap detections are indicators, not proof of wrongdoing in themselves; they are intended to support
  further investigation by journalists, NGOs, or competent authorities. Coordinates and timestamps are
  reproduced as received from upstream sources and may contain errors. krill-watch is licensed under
  GPL-3.0 and produced in support of the Captain Paul Watson Foundation Krill Wars campaign.
  <br><br>
  <strong>Take action.</strong> The companion site
  <a href="https://krill-free.org">krill-free.org</a> turns the evidence in this report into
  one-click consumer pressure on the brands and retailers downstream of these vessels —
  Aker BioMarine / MegaRed / Kirkland / Carrefour / Tesco / Costco and others.
  <br><br>
  Report fingerprint: <code>{{ ident.name|lower|replace(' ', '_') }}_{{ generated_at_compact }}</code>
</div>

</body>
</html>
"""


def _build_narrative(profile: dict[str, Any]) -> str:
    """Compose a short prose risk summary from the profile."""
    ident = profile.get("identity", {})
    risk = profile.get("risk", {})
    activity = profile.get("activity", {})
    name = ident.get("name", "This vessel")

    if ident.get("friendly"):
        return (
            f"{name} is a Captain Paul Watson Foundation campaign vessel and is shown on "
            "the dashboard for situational awareness only. No risk assessment is performed."
        )

    crit = risk.get("ais_gaps_critical", 0)
    susp = risk.get("ais_gaps_suspicious", 0)
    fishing = activity.get("fishing_hours", 0)
    encounters = activity.get("encounter_count", 0)

    parts: list[str] = []
    if crit > 0:
        parts.append(
            f"{crit} AIS shutdown(s) of more than 24 hours were observed inside a "
            "marine protected area or penguin-colony buffer zone — a strong indicator "
            "of unreported fishing activity that warrants formal investigation."
        )
    if susp > 0:
        parts.append(
            f"{susp} additional AIS gap(s) longer than 6 hours occurred within the "
            "Southern Ocean envelope. Repeated gaps of this kind are commonly associated "
            "with at-sea transshipment or attempts to avoid surveillance."
        )
    if encounters > 0:
        parts.append(
            f"{encounters} at-sea encounter(s) with other vessels were detected by GFW "
            "during the lookback window. Encounters in remote waters are a recognised "
            "risk factor for IUU fishing and possible transshipment."
        )
    if fishing:
        parts.append(f"Total detected fishing time was {fishing} hours.")

    if not parts:
        parts.append(
            f"No anomalous AIS or fishing-event signals were detected for {name} during "
            "the lookback window. This is consistent with normal, reported operations."
        )

    return " ".join(parts)


def _severity_for(profile: dict[str, Any]) -> str:
    if profile.get("identity", {}).get("friendly"):
        return "CPWF"
    risk = profile.get("risk", {})
    if risk.get("ais_gaps_critical", 0) > 0:
        return "CRITICAL"
    if risk.get("ais_gaps_suspicious", 0) > 0:
        return "SUSPICIOUS"
    return "NORMAL"


def render_report(
    profile: dict[str, Any],
    *,
    out_dir: str | Path = "output/reports",
    version: str = "0.1.0",
    write_pdf: bool = False,
) -> dict[str, Path | None]:
    """Render an evidence report for one vessel.

    Args:
        profile: An OSINT profile dict (output of :func:`osint_profiler.build_profile`).
        out_dir: Directory in which to drop the report.
        version: Version string injected into the report header.
        write_pdf: If True, also produce a PDF via WeasyPrint.

    Returns:
        Dict with ``html`` and ``pdf`` Path entries (``pdf`` may be ``None``).
    """
    ident = profile.get("identity", {})
    name = ident.get("name", "vessel")
    slug = name.lower().replace(" ", "_")
    today = datetime.now(UTC)
    stamp = today.strftime("%Y%m%d")

    ctx = {
        "ident": ident,
        "lookback": profile.get("lookback", {"days": 90}),
        "activity": profile.get("activity", {}),
        "risk": profile.get("risk", {}),
        "alerts": profile.get("alerts", []),
        "severity": _severity_for(profile),
        "narrative": _build_narrative(profile),
        "generated_at": today.strftime("%Y-%m-%d %H:%M UTC"),
        "generated_at_compact": today.strftime("%Y%m%dT%H%M%SZ"),
        "version": version,
    }

    html = Template(REPORT_TEMPLATE).render(**ctx)

    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    html_path = out_path / f"{slug}_{stamp}.html"
    html_path.write_text(html, encoding="utf-8")

    pdf_path: Path | None = None
    if write_pdf:
        try:
            from weasyprint import HTML  # noqa: WPS433 — optional dependency

            pdf_path = out_path / f"{slug}_{stamp}.pdf"
            HTML(string=html).write_pdf(str(pdf_path))
        except Exception as exc:  # noqa: BLE001
            logger.warning("PDF rendering failed for %s: %s", name, exc)
            pdf_path = None

    return {"html": html_path, "pdf": pdf_path}


def render_all(
    profiles: list[dict[str, Any]],
    *,
    out_dir: str | Path = "output/reports",
    write_pdf: bool = False,
    version: str = "0.1.0",
) -> list[dict[str, Path | None]]:
    """Render reports for every profile."""
    results = []
    for p in profiles:
        results.append(render_report(p, out_dir=out_dir, write_pdf=write_pdf, version=version))
    return results
