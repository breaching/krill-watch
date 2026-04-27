"""In-process pub/sub bus used to push live updates to SSE subscribers.

The dashboard frontend opens an EventSource against ``/api/stream`` and
expects three event kinds:

* ``position`` — a vessel position arrived, payload is a position dict.
* ``vessel`` — a vessel's status row changed (severity / zones / last_seen).
* ``event`` — a new ``vessel_events`` row was inserted (zone entry, gap, …).

Workers publish via :func:`EventBus.publish`. Each subscriber has its own
unbounded :class:`asyncio.Queue`; if a slow client lags behind, only that
client's queue grows — everyone else keeps streaming at full speed.
"""
from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from typing import Any

logger = logging.getLogger(__name__)


class EventBus:
    """Async fan-out to every subscriber currently holding a queue."""

    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
        self._lock = asyncio.Lock()

    async def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=512)
        async with self._lock:
            self._subscribers.add(q)
        return q

    async def unsubscribe(self, q: asyncio.Queue[dict[str, Any]]) -> None:
        async with self._lock:
            self._subscribers.discard(q)

    def publish(self, kind: str, payload: dict[str, Any]) -> None:
        """Fire-and-forget broadcast.

        Drops silently for any subscriber whose queue is full. We prefer
        liveness for fast clients over guaranteed delivery for slow ones.
        """
        msg = {"kind": kind, "payload": payload}
        for q in list(self._subscribers):
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:
                logger.warning("dropping event for slow subscriber (queue full)")

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    async def stream(self) -> AsyncIterator[dict[str, Any]]:
        """Convenience: yield events for one subscriber until cancelled."""
        q = await self.subscribe()
        try:
            while True:
                msg = await q.get()
                yield msg
        finally:
            await self.unsubscribe(q)
