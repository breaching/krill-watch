"""krill-watch CLI entry point.

Usage examples:
    python main.py --mode full
    python main.py --mode map
    python main.py --mode report --vessel "Antarctic Sea"
    python main.py --mode alerts
    python main.py --mode watch --interval 6h
    python main.py --mode transhipment-review --since 7d \
        --out output/transhipments_2026-W17.html
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import re
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from rich.console import Console
from rich.table import Table

from src import __version__
from src.gfw_client import GFWClient
from src.map_builder import build_dashboard
from src.notifier import send_alerts
from src.osint_profiler import build_all_profiles, build_profile
from src.report_generator import render_all, render_report
from src.transhipment_detector import (
    ScoredEncounter,
    TranshipmentDetector,
    VesselRef,
)
from src.transhipment_report import default_out_path, render_transhipment_review
from src.vessel_db import Fleet, Vessel, load_fleet

console = Console()
logger = logging.getLogger("krill-watch")


# ---------------------------------------------------------------- helpers
def _setup_logging(verbose: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )


def _parse_interval(s: str) -> int:
    """Parse '6h', '30m', '120s' -> seconds."""
    m = re.fullmatch(r"\s*(\d+)\s*([smh]?)\s*", s.lower())
    if not m:
        raise argparse.ArgumentTypeError(f"invalid interval: {s!r}")
    n, unit = int(m.group(1)), m.group(2) or "s"
    return n * {"s": 1, "m": 60, "h": 3600}[unit]


def _parse_since(spec: str) -> tuple[datetime, datetime]:
    """Parse a --since argument into (start, end) UTC-aware datetimes.

    Accepted forms:
        "7d", "14d", "30d"   -> [now - Nd, now]
        ISO 8601 datetime    -> [parsed, now]
    """
    now = datetime.now(UTC)
    s = spec.strip().lower()
    m = re.fullmatch(r"(\d+)d", s)
    if m:
        return now - timedelta(days=int(m.group(1))), now
    try:
        start = datetime.fromisoformat(spec.replace("Z", "+00:00"))
    except ValueError as exc:
        raise argparse.ArgumentTypeError(
            f"invalid --since: {spec!r} (expected '7d' or ISO datetime)"
        ) from exc
    if start.tzinfo is None:
        start = start.replace(tzinfo=UTC)
    return start, now


def _load_profiles_from_disk(profiles_dir: Path) -> list[dict[str, Any]]:
    """Reload previously-built profiles from JSON. Used by --mode map."""
    out: list[dict[str, Any]] = []
    for f in sorted(profiles_dir.glob("*.json")):
        with f.open("r", encoding="utf-8") as fh:
            out.append(json.load(fh))
    return out


def _print_alerts_table(profiles: list[dict[str, Any]]) -> int:
    """Print all SUSPICIOUS+CRITICAL alerts as a Rich table; return their count."""
    rows: list[tuple[str, dict[str, Any]]] = []
    for p in profiles:
        for a in p.get("alerts", []):
            if a.get("severity") in ("SUSPICIOUS", "CRITICAL"):
                rows.append((p["identity"]["name"], a))
    rows.sort(key=lambda r: (r[1].get("severity") != "CRITICAL", r[1].get("start")), reverse=False)

    table = Table(title=f"krill-watch alerts - {len(rows)} flagged")
    table.add_column("Severity", style="bold")
    table.add_column("Vessel")
    table.add_column("Start (UTC)")
    table.add_column("Duration")
    table.add_column("Coord")
    table.add_column("Zones")
    for name, a in rows:
        sev = a["severity"]
        style = "red" if sev == "CRITICAL" else "yellow"
        coord = (
            f"{a['start_lat']:.2f},{a['start_lon']:.2f}"
            if a.get("start_lat") is not None and a.get("start_lon") is not None
            else "-"
        )
        table.add_row(
            f"[{style}]{sev}[/{style}]",
            name,
            a["start"][:16].replace("T", " "),
            f"{a['duration_hours']:.1f} h",
            coord,
            ", ".join(a.get("zones_entered", [])) or "-",
        )
    console.print(table)
    return len(rows)


# ---------------------------------------------------------------- modes
async def cmd_full(args: argparse.Namespace, fleet: Fleet) -> int:
    """Fetch everything -> profiles -> dashboard -> reports."""
    lookback = int(os.getenv("LOOKBACK_DAYS", "90"))
    susp = float(os.getenv("GAP_SUSPICIOUS_HOURS", "6"))
    crit = float(os.getenv("GAP_CRITICAL_HOURS", "24"))

    targets = fleet.vessels  # include friendly for the map; profiler short-circuits them
    console.print(f"[bold]krill-watch[/bold] v{__version__} - fetching data for {len(targets)} vessels...")

    async with GFWClient(cache_ttl_seconds=int(os.getenv("CACHE_TTL_SECONDS", "21600"))) as client:
        profiles = await build_all_profiles(
            targets,
            client=client,
            lookback_days=lookback,
            suspicious_hours=susp,
            critical_hours=crit,
        )

    html_path = build_dashboard(profiles)
    console.print(f"  [green][OK][/green] dashboard -> {html_path}")

    results = render_all(profiles, write_pdf=args.pdf, version=__version__)
    console.print(f"  [green][OK][/green] {len(results)} evidence reports -> output/reports/")

    n_alerts = _print_alerts_table(profiles)
    n_critical = sum(
        1 for p in profiles for a in p.get("alerts", []) if a.get("severity") == "CRITICAL"
    )
    console.print(
        f"\n[bold]Summary:[/bold] {len(profiles)} vessels tracked * "
        f"{n_alerts} suspicious gaps * [red]{n_critical} critical alerts[/red]"
    )
    return 0


def cmd_map(args: argparse.Namespace, fleet: Fleet) -> int:
    """Rebuild dashboard from cached profiles."""
    profiles = _load_profiles_from_disk(Path("data/profiles"))
    if not profiles:
        console.print("[red]No cached profiles in data/profiles/. Run --mode full first.[/red]")
        return 1
    html_path = build_dashboard(profiles)
    console.print(f"[green][OK][/green] dashboard -> {html_path}")
    return 0


async def cmd_report(args: argparse.Namespace, fleet: Fleet) -> int:
    """Generate a report for a single vessel."""
    vessel: Vessel | None = fleet.by_name(args.vessel)
    if not vessel:
        console.print(f"[red]Vessel not found: {args.vessel!r}[/red]")
        console.print("Known vessels: " + ", ".join(v.name for v in fleet.vessels))
        return 1

    async with GFWClient() as client:
        profile = await build_profile(vessel, client=client)

    Path("data/profiles").mkdir(parents=True, exist_ok=True)
    slug = vessel.name.lower().replace(" ", "_")
    with (Path("data/profiles") / f"{slug}.json").open("w", encoding="utf-8") as fh:
        json.dump(profile, fh, ensure_ascii=False, indent=2)

    paths = render_report(profile, write_pdf=args.pdf, version=__version__)
    console.print(f"[green][OK][/green] {paths['html']}")
    if paths["pdf"]:
        console.print(f"[green][OK][/green] {paths['pdf']}")
    return 0


def cmd_alerts(args: argparse.Namespace, fleet: Fleet) -> int:
    """Print currently-known alerts from cached profiles."""
    profiles = _load_profiles_from_disk(Path("data/profiles"))
    if not profiles:
        console.print("[red]No cached profiles. Run --mode full first.[/red]")
        return 1
    n = _print_alerts_table(profiles)
    return 0 if n == 0 else 1  # non-zero exit lets cron / shell react


async def cmd_watch(args: argparse.Namespace, fleet: Fleet) -> int:
    """Polling loop: re-run --mode full every interval, push CRITICAL alerts."""
    interval = _parse_interval(args.interval)
    console.print(f"[bold]Watch mode[/bold] - every {interval}s. Ctrl-C to stop.")
    while True:
        try:
            await cmd_full(args, fleet)
            profiles = _load_profiles_from_disk(Path("data/profiles"))
            from src.ais_monitor import GapAlert  # local import to avoid cycles

            alerts: list[GapAlert] = []
            for p in profiles:
                for a in p.get("alerts", []):
                    if a.get("severity") == "CRITICAL":
                        alerts.append(
                            GapAlert(
                                vessel_name=p["identity"]["name"],
                                vessel_mmsi=p["identity"].get("mmsi"),
                                vessel_imo=p["identity"].get("imo"),
                                start=datetime.fromisoformat(a["start"]),
                                end=datetime.fromisoformat(a["end"]),
                                duration_hours=a["duration_hours"],
                                start_lat=a.get("start_lat"),
                                start_lon=a.get("start_lon"),
                                end_lat=a.get("end_lat"),
                                end_lon=a.get("end_lon"),
                                severity="CRITICAL",
                                zones_entered=a.get("zones_entered", []),
                            )
                        )
            sent = await send_alerts(alerts)
            if sent:
                console.print(f"[cyan]-> pushed {sent} alert(s) to webhook(s)[/cyan]")
        except Exception:  # noqa: BLE001
            console.print_exception()

        console.print(f"[dim]sleeping {interval}s ...[/dim]")
        await asyncio.sleep(interval)


async def cmd_transhipment_review(args: argparse.Namespace, fleet: Fleet) -> int:
    """Generate the weekly Transhipment Review HTML (livrable principal CPWF).

    Loops over the trackable krill fleet, fetches encounter events + AIS gaps
    from GFW, scores each encounter against the multi-signal rule set, and
    renders the audit-trailed HTML report.
    """
    from server.zones import ZoneIndex  # local import — avoids loading shapely on every CLI run

    since_dt, until_dt = _parse_since(args.since)
    out_path = Path(args.out) if args.out else default_out_path(until_dt)

    console.print(
        f"[bold]Transhipment Review[/bold] · "
        f"[dim]{since_dt.date()} → {until_dt.date()}[/dim]"
    )

    zones = ZoneIndex()
    detector = TranshipmentDetector(zones=zones)

    targets = [v for v in fleet.vessels if not getattr(v, "friendly", False) and v.imo or v.mmsi]
    all_scored: list[ScoredEncounter] = []
    seen_encounter_ids: set[str] = set()

    async with GFWClient(cache_ttl_seconds=int(os.getenv("CACHE_TTL_SECONDS", "21600"))) as client:
        for vessel in targets:
            vessel_id = await _resolve_gfw_vessel_id(client, vessel)
            vessel_a = VesselRef(name=vessel.name, imo=vessel.imo, mmsi=vessel.mmsi, flag=vessel.flag)
            if not vessel_id:
                continue
            try:
                events = await client.get_encounters(vessel_id, since_dt, until_dt)
                gaps = await client.get_ais_gaps(vessel_id, since_dt, until_dt)
            except Exception as exc:  # noqa: BLE001
                logger.warning("transhipment-review: GFW fetch failed for %s (%s)", vessel.name, exc)
                continue
            scored = detector.score_events(events, vessel_a=vessel_a, vessel_a_gaps=gaps)
            for enc in scored:
                if enc.encounter_id not in seen_encounter_ids:
                    seen_encounter_ids.add(enc.encounter_id)
                    all_scored.append(enc)

    all_scored.sort(key=lambda s: (s.start_utc, s.encounter_id))

    rendered = render_transhipment_review(
        all_scored,
        since=since_dt,
        until=until_dt,
        out_path=out_path,
        version=__version__,
    )

    n_critical = sum(1 for s in all_scored if s.tier == "CRITICAL")
    n_flagged = sum(1 for s in all_scored if s.tier == "FLAGGED")
    n_normal = sum(1 for s in all_scored if s.tier == "NORMAL")
    console.print(
        f"  [green][OK][/green] {len(all_scored)} encounters scored "
        f"([red]{n_critical} CRITICAL[/red], "
        f"[yellow]{n_flagged} FLAGGED[/yellow], "
        f"{n_normal} below threshold)"
    )
    console.print(f"  [green][OK][/green] report -> {rendered}")
    return 0


async def _resolve_gfw_vessel_id(client: GFWClient, vessel: Vessel) -> str | None:
    """Look up the GFW internal vesselId for a fleet entry, IMO first, MMSI fallback."""
    try:
        if vessel.imo:
            res = await client.search_vessel(imo=vessel.imo)
            if res:
                return res[0].get("id") or res[0].get("vesselId")
        if vessel.mmsi:
            res = await client.search_vessel(mmsi=vessel.mmsi)
            if res:
                return res[0].get("id") or res[0].get("vesselId")
    except Exception as exc:  # noqa: BLE001
        logger.debug("vessel id lookup failed for %s: %s", vessel.name, exc)
    return None


# ---------------------------------------------------------------- main
def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="krill-watch", description=__doc__)
    p.add_argument(
        "--mode",
        choices=["full", "map", "report", "alerts", "watch", "transhipment-review"],
        default="full",
    )
    p.add_argument("--vessel", help="vessel name (for --mode report)")
    p.add_argument("--interval", default="6h", help="watch-mode interval (e.g. 6h, 30m)")
    p.add_argument("--pdf", action="store_true", help="also render PDF reports (requires WeasyPrint)")
    p.add_argument(
        "--fleet", default="config/krill_fleet.json", help="path to fleet JSON"
    )
    p.add_argument(
        "--since",
        default="7d",
        help="transhipment-review window: '7d', '14d', '30d', or ISO 8601 datetime",
    )
    p.add_argument(
        "--out",
        default=None,
        help="transhipment-review output path (default: output/transhipments_<ISO_WEEK>.html)",
    )
    p.add_argument("-v", "--verbose", action="store_true")
    return p


def main(argv: list[str] | None = None) -> int:
    load_dotenv()
    args = build_parser().parse_args(argv)
    _setup_logging(args.verbose)

    fleet = load_fleet(args.fleet)
    console.print(
        f"[dim]Loaded fleet:[/dim] {len(fleet.vessels)} vessels "
        f"({len(fleet.trackable())} with identifiers)"
    )

    if args.mode == "full":
        return asyncio.run(cmd_full(args, fleet))
    if args.mode == "map":
        return cmd_map(args, fleet)
    if args.mode == "report":
        if not args.vessel:
            console.print("[red]--vessel is required for --mode report[/red]")
            return 1
        return asyncio.run(cmd_report(args, fleet))
    if args.mode == "alerts":
        return cmd_alerts(args, fleet)
    if args.mode == "watch":
        return asyncio.run(cmd_watch(args, fleet))
    if args.mode == "transhipment-review":
        return asyncio.run(cmd_transhipment_review(args, fleet))
    return 1


if __name__ == "__main__":
    sys.exit(main())
