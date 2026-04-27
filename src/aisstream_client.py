"""Real-time AIS subscriber for AISStream.io.

AISStream.io exposes a free WebSocket feed of decoded AIS messages worldwide.
We subscribe on the MMSIs of the krill fleet and persist position reports
into DuckDB so the gap monitor can detect new transponder shutdowns in
near-real-time.

Documentation: https://aisstream.io/documentation
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
from collections.abc import Iterable
from datetime import UTC, datetime
from pathlib import Path

import duckdb
import websockets

logger = logging.getLogger(__name__)

AISSTREAM_URL = "wss://stream.aisstream.io/v0/stream"


class AISStreamClient:
    """Stream live AIS positions for a set of MMSIs into DuckDB.

    Args:
        api_key: AISStream API key. Defaults to ``AISSTREAM_API_KEY`` env var.
        db_path: Path to the DuckDB file. Created on first use.
    """

    def __init__(
        self,
        api_key: str | None = None,
        db_path: str | Path = "data/krill_watch.duckdb",
    ) -> None:
        self.api_key = api_key or os.getenv("AISSTREAM_API_KEY")
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        """Create the positions table if it doesn't exist."""
        con = duckdb.connect(str(self.db_path))
        try:
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS ais_positions (
                    mmsi        VARCHAR NOT NULL,
                    ts          TIMESTAMP NOT NULL,
                    lat         DOUBLE,
                    lon         DOUBLE,
                    sog_knots   DOUBLE,
                    cog_deg     DOUBLE,
                    heading_deg DOUBLE,
                    nav_status  VARCHAR,
                    raw         JSON
                );
                CREATE INDEX IF NOT EXISTS idx_ais_mmsi_ts
                    ON ais_positions (mmsi, ts);
                """
            )
        finally:
            con.close()

    async def subscribe(
        self,
        mmsis: Iterable[str],
        bbox: list[list[float]] | None = None,
    ) -> None:
        """Open the WebSocket and write incoming positions to DuckDB.

        Args:
            mmsis: Iterable of 9-digit MMSI strings to filter on.
            bbox: Optional bounding box as ``[[minLat, minLon], [maxLat, maxLon]]``.
                Defaults to the Southern Ocean envelope.

        Runs forever — cancel the task to stop.
        """
        if not self.api_key:
            raise RuntimeError(
                "AISSTREAM_API_KEY missing — set it in .env to enable live AIS."
            )

        mmsi_list = [m for m in mmsis if m]
        if not mmsi_list:
            logger.warning("No MMSIs provided — AISStream subscription skipped.")
            return

        bbox = bbox or [[-78.0, -90.0], [-45.0, -20.0]]
        sub = {
            "APIKey": self.api_key,
            "BoundingBoxes": [bbox],
            "FiltersShipMMSI": mmsi_list,
            "FilterMessageTypes": ["PositionReport"],
        }

        backoff = 2
        while True:
            try:
                async with websockets.connect(AISSTREAM_URL) as ws:
                    await ws.send(json.dumps(sub))
                    logger.info(
                        "AISStream subscribed mmsis=%d bbox=%s",
                        len(mmsi_list),
                        bbox,
                    )
                    backoff = 2
                    async for raw in ws:
                        await self._handle_message(raw)
            except websockets.WebSocketException as exc:
                logger.warning("AISStream socket error: %s — reconnecting in %ds",
                               exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 60)

    async def _handle_message(self, raw: str | bytes) -> None:
        """Parse an AISStream message and insert into DuckDB."""
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            return

        if msg.get("MessageType") != "PositionReport":
            return

        meta = msg.get("MetaData", {})
        body = msg.get("Message", {}).get("PositionReport", {})

        mmsi = str(meta.get("MMSI") or body.get("UserID") or "").strip()
        if not mmsi:
            return

        ts_iso = meta.get("time_utc")
        try:
            ts = datetime.fromisoformat(ts_iso.replace(" UTC", "+00:00")) \
                if ts_iso else datetime.now(UTC)
        except ValueError:
            ts = datetime.now(UTC)

        row = (
            mmsi,
            ts,
            body.get("Latitude") or meta.get("latitude"),
            body.get("Longitude") or meta.get("longitude"),
            body.get("Sog"),
            body.get("Cog"),
            body.get("TrueHeading"),
            str(body.get("NavigationalStatus", "")),
            json.dumps(msg, ensure_ascii=False),
        )

        # DuckDB handles concurrent writes from a single process well;
        # for multi-process we'd want a queue.
        con = duckdb.connect(str(self.db_path))
        try:
            con.execute(
                "INSERT INTO ais_positions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                row,
            )
        finally:
            con.close()
