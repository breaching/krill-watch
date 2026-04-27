"""Tests for the geofence index — especially the D1MPA penguin buffers (P1.2).

These tests pin the contract that the campaign-narrative buffers (30/40 km
rings around priority colonies) are loaded, classified as protected, and
trigger SUSPICIOUS severity on entry.
"""
from __future__ import annotations

from server.zones import ZoneIndex


def test_index_loads_priority_d1mpa_categories() -> None:
    idx = ZoneIndex()
    cats = {z.category for z in idx.zones}
    assert "penguin_buffer" in cats
    assert "penguin_colony" in cats
    # 6 priority colonies × (30 km + 40 km) = 12 buffer polygons.
    buffers = [z for z in idx.zones if z.category == "penguin_buffer"]
    assert len(buffers) == 12


def test_priority_d1mpa_buffer_marks_protected() -> None:
    idx = ZoneIndex()
    buf = next(z for z in idx.zones if z.category == "penguin_buffer")
    assert buf.is_protected is True


def test_inside_priority_buffer_is_suspicious() -> None:
    idx = ZoneIndex()
    # Cap Shirreff centroid (-62.467, -60.783); a point right on top of it
    # must be inside the 30 km campaign ring.
    zones = idx.at(-62.467, -60.783)
    assert any(z.category == "penguin_buffer" for z in zones)
    assert idx.severity_for(zones) in ("SUSPICIOUS", "CRITICAL")


def test_outside_any_priority_buffer_falls_through() -> None:
    idx = ZoneIndex()
    # Point in mid-Atlantic, far from any colony or fishery zone.
    zones = idx.at(0.0, -30.0)
    assert idx.severity_for(zones) == "OPEN_WATER"
