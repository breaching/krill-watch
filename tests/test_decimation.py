"""Unit tests for the track decimation helper."""
from __future__ import annotations

from server.decimation import decimate


def test_no_decimation_under_threshold() -> None:
    points = list(range(100))
    out, decimated = decimate(points, max_points=200)
    assert decimated is False
    assert out is points  # same list returned, no copy
    assert len(out) == 100


def test_no_decimation_at_threshold() -> None:
    points = list(range(500))
    out, decimated = decimate(points, max_points=500)
    assert decimated is False
    assert len(out) == 500


def test_decimates_to_cap_with_endpoints_preserved() -> None:
    points = list(range(10_000))
    out, decimated = decimate(points, max_points=5000)
    assert decimated is True
    assert len(out) <= 5000
    assert out[0] == 0
    assert out[-1] == 9999


def test_huge_input_decimates_to_max_points_or_less() -> None:
    points = list(range(130_000))
    out, decimated = decimate(points, max_points=5000)
    assert decimated is True
    assert len(out) <= 5000
    assert out[0] == 0
    assert out[-1] == 129_999


def test_first_and_last_always_preserved() -> None:
    """Even with weird input sizes the endpoints must round-trip."""
    for n in (5001, 5002, 7777, 999_999):
        points = list(range(n))
        out, _ = decimate(points, max_points=5000)
        assert out[0] == 0, f"missing first for n={n}"
        assert out[-1] == n - 1, f"missing last for n={n}"


def test_dicts_pass_through() -> None:
    """Decimation is type-agnostic — dict points round-trip unchanged."""
    points = [{"ts": f"t{i}", "lat": float(i), "lon": float(-i)} for i in range(20_000)]
    out, decimated = decimate(points, max_points=2000)
    assert decimated is True
    assert len(out) <= 2000
    assert out[0] == points[0]
    assert out[-1] == points[-1]
