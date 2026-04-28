"""Lightweight track decimation helpers.

When a long historical window is requested (e.g. 90 days at 1-min cadence ≈
130k points), shipping every point to the browser is wasteful. We apply
uniform-stride downsampling, always preserving the first and last point so
the visible polyline endpoints match reality.

Douglas-Peucker would preserve shape better at the cost of more code and
no strong benefit for the investigator UI; uniform stride is good enough
to keep render budget low while showing where gaps are.
"""
from __future__ import annotations

from typing import TypeVar

T = TypeVar("T")

DEFAULT_MAX_POINTS = 5000


def decimate(points: list[T], max_points: int = DEFAULT_MAX_POINTS) -> tuple[list[T], bool]:
    """Reduce ``points`` to at most ``max_points``, preserving first + last.

    Returns ``(decimated_points, was_decimated)``. When the input length is
    at or below ``max_points``, the same list is returned unchanged.
    """
    n = len(points)
    if n <= max_points or max_points < 2:
        return points, False
    # We want to emit max_points evenly-spaced indices, including 0 and n-1.
    stride = (n - 1) / (max_points - 1)
    out: list[T] = []
    last_emitted_index = -1
    for i in range(max_points):
        idx = round(i * stride)
        if idx == last_emitted_index:
            continue
        out.append(points[idx])
        last_emitted_index = idx
    # Defensive: ensure last point preserved (rounding can drop it on edge cases).
    if out[-1] is not points[-1]:
        out.append(points[-1])
    return out, True
