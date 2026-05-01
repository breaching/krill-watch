"""Curated incident timeline for the krill fleet.

Source of truth is ``config/incidents.json``. Each entry must cite a public
URL — the loader rejects records without ``source_urls`` to keep invented or
unverifiable incidents out of the dashboard.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator

Confidence = Literal["HIGH", "MEDIUM", "LOW"]
IncidentType = Literal[
    "campaign_collision",
    "closure_violation",
    "bycatch",
    "policy_block",
    "ais_outage",
    "transshipment",
    "observer_report",
    "sanction",
    "other",
]


class Incident(BaseModel):
    """A single documented incident.

    A vessel_slug of ``None`` means the incident is fleet-wide or policy-level
    (e.g. a CCAMLR closure breach involving multiple unnamed vessels).
    """

    id: str
    date: str
    vessel_slug: str | None = None
    incident_type: IncidentType
    title: str
    summary: str
    title_fr: str | None = None
    summary_fr: str | None = None
    source_urls: list[str] = Field(default_factory=list)
    confidence: Confidence
    tags: list[str] = Field(default_factory=list)

    @field_validator("source_urls")
    @classmethod
    def _at_least_one_source(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("incident must cite at least one source URL")
        for u in v:
            if not u.startswith(("http://", "https://")):
                raise ValueError(f"source URL must be http(s): {u!r}")
        return v


class IncidentMetadata(BaseModel):
    source: str
    last_updated: str
    notes: str | None = None


class IncidentTimeline(BaseModel):
    metadata: IncidentMetadata
    incidents: list[Incident] = Field(default_factory=list)

    def for_slug(self, slug: str | None) -> list[Incident]:
        """Return incidents tied to the given vessel slug, plus fleet-wide ones.

        Fleet-wide incidents (``vessel_slug=None``) appear in every vessel's
        timeline because they describe the operational context the vessel is
        part of (closure breaches, policy blocks).
        """
        return [i for i in self.incidents if i.vessel_slug == slug or i.vessel_slug is None]


def load_incidents(path: str | Path = "config/incidents.json") -> IncidentTimeline:
    """Load and validate the incident timeline JSON file."""
    p = Path(path)
    if not p.exists():
        return IncidentTimeline(
            metadata=IncidentMetadata(source="empty", last_updated="—"),
            incidents=[],
        )
    with p.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return IncidentTimeline.model_validate(data)
