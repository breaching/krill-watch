"""Public contribution storage + admin notification (P3-T05).

The /api/contributions route delegates to ``submit_contribution`` here:

1. Allocates a UUID + on-disk folder under ``data/contributions/<id>/``.
2. If a photo blob is provided, validates the size/MIME and writes it to
   that folder (filename slugified).
3. Inserts the row into the ``contributions`` DuckDB table.
4. If ``KRILL_ADMIN_DISCORD_WEBHOOK`` is set, fires a non-PII summary
   to it. Failure to notify never blocks the submission.

The submitter's email is intentionally never included in the webhook
payload; admins read it inside the DB only.
"""
from __future__ import annotations

import logging
import os
import re
import uuid
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx

from server.store import Store

logger = logging.getLogger(__name__)

VALID_CATEGORIES = {
    "vessel-sighting",
    "transhipment",
    "ais-anomaly",
    "other",
}

MAX_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB, matches the front-end limit
ALLOWED_PHOTO_MIMES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
}
DEFAULT_STORAGE_ROOT = Path("data/contributions")


@dataclass
class PhotoBlob:
    """Single uploaded image. Soft-validated by category-aware caller."""

    filename: str
    content_type: str
    data: bytes


@dataclass
class ContributionInput:
    category: str
    description: str
    contact_email: str | None = None
    contact_name: str | None = None
    vessel_name: str | None = None
    vessel_imo: str | None = None
    vessel_mmsi: str | None = None
    observed_at: datetime | None = None
    observed_lat: float | None = None
    observed_lon: float | None = None
    photo: PhotoBlob | None = None


class ContributionError(ValueError):
    """Raised on validation failure — surfaced as a 422 by the API."""


def _kebab_filename(name: str) -> str:
    stem = name.rsplit(".", 1)[0]
    ext = name.rsplit(".", 1)[1].lower() if "." in name else "bin"
    stem = re.sub(r"[^a-zA-Z0-9._-]+", "-", stem).strip("-").lower()
    return f"{stem or 'photo'}.{ext}"


def _validate(input_: ContributionInput) -> None:
    if input_.category not in VALID_CATEGORIES:
        raise ContributionError(
            f"unknown category {input_.category!r} (allowed: {sorted(VALID_CATEGORIES)})"
        )
    desc = (input_.description or "").strip()
    if len(desc) < 50:
        raise ContributionError(
            "description must be at least 50 characters"
        )
    if input_.photo is not None:
        if input_.photo.content_type.lower() not in ALLOWED_PHOTO_MIMES:
            raise ContributionError(
                f"unsupported photo mime: {input_.photo.content_type}"
            )
        if len(input_.photo.data) > MAX_PHOTO_BYTES:
            raise ContributionError(
                f"photo too large ({len(input_.photo.data)} bytes; max {MAX_PHOTO_BYTES})"
            )
    if input_.contact_email is not None:
        # Cheap email shape check — belt-and-braces; the front-end has
        # already validated `type=email`.
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", input_.contact_email):
            raise ContributionError("invalid contact_email format")


def _short_id(contribution_id: str) -> str:
    """First 8 chars of the UUID — the public reference shown to users."""
    return contribution_id.split("-", 1)[0]


def _summary_for_webhook(input_: ContributionInput, contribution_id: str) -> str:
    parts: list[str] = [f"Category: {input_.category}"]
    if input_.vessel_name:
        parts.append(f"Vessel: {input_.vessel_name}")
    if input_.vessel_imo:
        parts.append(f"IMO {input_.vessel_imo}")
    if input_.observed_at:
        parts.append(f"Observed: {input_.observed_at.isoformat()}")
    parts.append(f"Ref: {_short_id(contribution_id)}")
    return " · ".join(parts)


async def notify_admin(
    summary: str,
    *,
    client: httpx.AsyncClient | None = None,
) -> bool:
    """POST a Discord-style embed to KRILL_ADMIN_DISCORD_WEBHOOK if set.

    Email + reviewer notes are deliberately excluded so the webhook
    target (a chat channel) never carries PII.
    """
    url = os.getenv("KRILL_ADMIN_DISCORD_WEBHOOK", "").strip()
    if not url:
        return False
    payload = {
        "embeds": [
            {
                "title": "New contribution received",
                "description": summary,
                "color": 16729389,  # krill orange
            }
        ]
    }
    own_client = client is None
    cli = client or httpx.AsyncClient(timeout=4.0)
    try:
        resp = await cli.post(url, json=payload)
        return resp.status_code // 100 == 2
    except httpx.HTTPError as exc:
        logger.warning("admin webhook failed: %s", exc)
        return False
    finally:
        if own_client:
            await cli.aclose()


async def submit_contribution(
    store: Store,
    input_: ContributionInput,
    *,
    storage_root: Path = DEFAULT_STORAGE_ROOT,
    client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    _validate(input_)

    contribution_id = str(uuid.uuid4())
    photo_path: str | None = None
    if input_.photo is not None:
        folder = storage_root / contribution_id
        folder.mkdir(parents=True, exist_ok=True)
        filename = _kebab_filename(input_.photo.filename or "photo.bin")
        target = folder / filename
        target.write_bytes(input_.photo.data)
        # Store the path relative to repo root so it stays portable
        # across dev / fly.io / a future S3 swap.
        photo_path = str(target.as_posix())

    store.insert_contribution(
        contribution_id=contribution_id,
        category=input_.category,
        description=input_.description.strip(),
        contact_email=(input_.contact_email or None),
        contact_name=(input_.contact_name or None),
        vessel_name=(input_.vessel_name or None),
        vessel_imo=(input_.vessel_imo or None),
        vessel_mmsi=(input_.vessel_mmsi or None),
        observed_at=input_.observed_at,
        observed_lat=input_.observed_lat,
        observed_lon=input_.observed_lon,
        photo_path=photo_path,
    )

    summary = _summary_for_webhook(input_, contribution_id)
    notified = await notify_admin(summary, client=client)
    if notified:
        logger.info("contribution %s — admin notified", _short_id(contribution_id))

    return {
        "id": contribution_id,
        "short_id": _short_id(contribution_id),
        "status": "received",
    }
