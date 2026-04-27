"""Render the weekly Transhipment Review HTML report.

Self-contained, single-file HTML output. No external resources, no JS.
Designed to be forwardable as an email attachment and printable on A4.

Pattern mirrors src/report_generator.py for visual cohérence.
"""
from __future__ import annotations

import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

from .transhipment_detector import (
    CALIBRATION_VERSION,
    ScoredEncounter,
    env_git_sha,
    partition_by_section,
    summarise,
)

logger = logging.getLogger(__name__)

TEMPLATE_DIR = Path("templates")
TEMPLATE_NAME = "transhipment_review.html.j2"


def _iso_week(d: datetime) -> str:
    iso = d.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _config_metadata_date(path: str | Path, key: str = "fetched") -> str:
    """Pull a 'fetched' (or other) date string out of a config file's metadata block."""
    p = Path(path)
    if not p.exists():
        return "—"
    try:
        with p.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data.get("metadata", {}).get(key) or "—"
    except (OSError, ValueError):
        return "—"


def _build_banners(
    encounters: list[ScoredEncounter],
    auth_reefers_path: str | Path,
) -> list[dict[str, str]]:
    banners: list[dict[str, str]] = []
    # Banner 1: stub state for CCAMLR auth reefers list.
    try:
        with Path(auth_reefers_path).open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if not (data.get("reefers") or []):
            banners.append({
                "kind": "warn",
                "text": (
                    "CCAMLR transhipment-authorised reefer list not yet compiled. "
                    "The 'reefer not authorised' signal is therefore triggered for "
                    "every encounter by default — scores in this report are "
                    "upper bounds. See calibration.md."
                ),
            })
    except (OSError, ValueError):
        pass

    # Banner 2: many intra-ARK encounters (likely fleet logistics).
    intra_ark = sum(
        1 for e in encounters
        if e.is_krill_priority
        and len(e.krill_operator_ids) >= 1
        and any(
            "Both vessels operated by the same krill operator" in n
            for n in e.notes
        )
    )
    if intra_ark and intra_ark > max(2, len(encounters) // 2):
        banners.append({
            "kind": "info",
            "text": (
                f"{intra_ark} intra-fleet krill-operator encounters detected — "
                "likely routine catcher×reefer logistics inside the same operator. "
                "Review carefully; high counts here do not on their own indicate "
                "infraction."
            ),
        })
    return banners


def render_transhipment_review(
    scored: list[ScoredEncounter],
    *,
    since: datetime,
    until: datetime,
    out_path: str | Path,
    version: str = "0.4.2",
    git_sha: str | None = None,
    locale: str = "en",
    auth_reefers_path: str | Path = "config/ccamlr_transhipment_authorized.json",
    iuu_path: str | Path = "config/ccamlr_iuu_vessels.json",
    ofac_path: str | Path = "config/ofac_fishing_sanctions.json",
    foc_path: str | Path = "config/foc_flags.json",
    template_dir: str | Path = TEMPLATE_DIR,
    template_name: str = TEMPLATE_NAME,
) -> Path:
    """Render to ``out_path`` and return the resulting path."""
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)

    env = Environment(
        loader=FileSystemLoader(str(template_dir)),
        autoescape=select_autoescape(["html", "xml"]),
        trim_blocks=False,
        lstrip_blocks=False,
    )
    template = env.get_template(template_name)

    section_krill, section_area, section_below = partition_by_section(scored)
    summary = summarise(scored)

    context: dict[str, Any] = {
        "locale": locale,
        "version": version,
        "git_sha": git_sha or env_git_sha(),
        "calibration_version": CALIBRATION_VERSION,
        "since_iso": since.strftime("%Y-%m-%d"),
        "until_iso": until.strftime("%Y-%m-%d"),
        "iso_week": _iso_week(until),
        "generated_at": datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC"),
        "summary": summary,
        "section_krill": section_krill,
        "section_area": section_area,
        "section_below": section_below,
        "banners": _build_banners(scored, auth_reefers_path),
        "source_dates": {
            "ccamlr_iuu": _config_metadata_date(iuu_path),
            "ccamlr_auth_reefers": _config_metadata_date(auth_reefers_path) or "stub",
            "ofac": _config_metadata_date(ofac_path),
            "foc": _config_metadata_date(foc_path),
        },
    }

    html = template.render(**context)
    out.write_text(html, encoding="utf-8")
    size_kb = out.stat().st_size / 1024
    if size_kb > 500:
        logger.warning(
            "transhipment review exceeded 500 KB target (actual: %.1f KB) — "
            "consider tightening template or filtering below_threshold rows",
            size_kb,
        )
    logger.info("transhipment review written to %s (%.1f KB)", out, size_kb)
    return out


def default_out_path(until: datetime, base_dir: str | Path = "output") -> Path:
    return Path(base_dir) / f"transhipments_{_iso_week(until)}.html"
