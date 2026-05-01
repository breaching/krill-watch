#!/usr/bin/env python3
"""DuckDB → S3-compatible cold backup.

Runs ``EXPORT DATABASE`` to a tarball, uploads it to a Backblaze B2 /
Cloudflare R2 / AWS S3 bucket, then applies a retention policy (14 daily
+ 8 weekly + 12 monthly snapshots, oldest beyond that pruned).

Designed to be invoked by:

* GitHub Actions cron (``.github/workflows/backup.yml``) — runs in a
  fresh Ubuntu container, has zero state, just needs the DB path or a
  ``fly machine exec`` to dump it first.
* fly.io machine cron (a sidecar process in production) — same script,
  reads the local DuckDB file directly and pipes the result to S3.

Why a tarball: DuckDB's ``EXPORT DATABASE`` produces a *folder* of CSV +
schema, which is the canonical, format-agnostic dump. Tarring it lets a
single object roundtrip through any S3 client. Restore reverses the
process: ``IMPORT DATABASE 'extracted_folder'``.

Why S3-compatible: B2 / R2 / S3 expose the same boto3 dialect, so a
single ``--endpoint-url`` flag picks the provider. Backblaze B2 is the
cheapest free tier for this size of DB (~10 MB compressed, well under
their 10 GB free).
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import re
import shutil
import sys
import tarfile
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

logger = logging.getLogger("backup_duckdb")


# Status sentinel — read by /api/health to surface "backup ran X hours ago"
# without leaking S3 credentials. Lives next to the DuckDB file by default
# so a single volume snapshot covers both.
BACKUP_STATUS_FILENAME = ".backup_status.json"


def write_status(
    db_path: Path,
    *,
    bucket: str,
    key: str,
    size_bytes: int,
    snapshots_kept: int,
    snapshots_pruned: int,
    ts: datetime,
) -> Path:
    """Atomically write the backup status sentinel next to the DuckDB file.

    The status file is JSON, ~200 bytes, and contains only metadata that's
    safe to surface on the public health endpoint: timestamp, bucket name
    (no creds), object key, size, and retention counts.
    """
    status_path = db_path.parent / BACKUP_STATUS_FILENAME
    payload = {
        "last_backup_at": ts.isoformat(),
        "bucket": bucket,
        "key": key,
        "size_bytes": int(size_bytes),
        "snapshots_kept": int(snapshots_kept),
        "snapshots_pruned": int(snapshots_pruned),
    }
    tmp = status_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    tmp.replace(status_path)
    return status_path


# ---------- DuckDB dump ----------------------------------------------------


def export_database(db_path: Path, dest_dir: Path) -> None:
    """Run ``EXPORT DATABASE`` on ``db_path`` into ``dest_dir``.

    The directory MUST not already exist (DuckDB raises otherwise). We
    delete it first if a previous failed run left it behind.
    """
    import duckdb  # imported lazily so the script stays importable in
    # CI environments where duckdb isn't installed yet.

    if dest_dir.exists():
        shutil.rmtree(dest_dir)
    dest_dir.parent.mkdir(parents=True, exist_ok=True)
    logger.info("opening duckdb at %s (read-only)", db_path)
    # Read-only so we don't lock the file from a running uvicorn worker.
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        # FORMAT PARQUET keeps the dump small (Parquet is ~10× smaller
        # than CSV for our position rows), and the resulting folder
        # imports back identically.
        con.execute(f"EXPORT DATABASE '{dest_dir.as_posix()}' (FORMAT PARQUET)")
        logger.info("exported to %s", dest_dir)
    finally:
        con.close()


def make_tarball(src_dir: Path, out: Path) -> int:
    """Tar+gzip ``src_dir`` to ``out``. Returns size in bytes."""
    out.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(out, "w:gz") as tf:
        tf.add(src_dir, arcname=src_dir.name)
    size = out.stat().st_size
    logger.info("tarball %s (%.1f MB)", out, size / 1024 / 1024)
    return size


# ---------- S3-compatible upload ------------------------------------------


def upload_object(
    *,
    local_path: Path,
    bucket: str,
    key: str,
    endpoint_url: str | None,
    region: str,
    access_key: str,
    secret_key: str,
) -> None:
    """Upload ``local_path`` to ``s3://{bucket}/{key}``.

    Imported lazily because boto3 is a heavy dep; the dump step is
    useful on its own (e.g. for a local restore-test script).
    """
    import boto3

    s3 = boto3.client(
        "s3",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        endpoint_url=endpoint_url,
        region_name=region,
    )
    s3.upload_file(str(local_path), bucket, key)
    logger.info("uploaded s3://%s/%s", bucket, key)


# ---------- Retention pruning --------------------------------------------


KEEP_DAILY = 14
KEEP_WEEKLY = 8
KEEP_MONTHLY = 12


def list_existing_keys(
    *,
    bucket: str,
    prefix: str,
    endpoint_url: str | None,
    region: str,
    access_key: str,
    secret_key: str,
) -> list[str]:
    import boto3

    s3 = boto3.client(
        "s3",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        endpoint_url=endpoint_url,
        region_name=region,
    )
    out: list[str] = []
    token = None
    while True:
        kw = {"Bucket": bucket, "Prefix": prefix}
        if token:
            kw["ContinuationToken"] = token
        resp = s3.list_objects_v2(**kw)
        out.extend(o["Key"] for o in resp.get("Contents", []))
        if not resp.get("IsTruncated"):
            break
        token = resp.get("NextContinuationToken")
    return out


def keys_to_delete(keys: list[str], now: datetime) -> list[str]:
    """Apply 14d + 8w + 12m retention.

    Each key is expected to match ``{prefix}/YYYY-MM-DD_HHMMSS.tar.gz``.
    Anything older than the longest retained window AND not in the
    weekly / monthly buckets gets pruned.
    """
    pat = re.compile(r"(\d{4}-\d{2}-\d{2})_(\d{6})\.tar\.gz$")
    keep: set[str] = set()
    by_day: dict[str, str] = {}  # iso date -> key (latest of that day)
    for k in keys:
        m = pat.search(k)
        if not m:
            continue
        date = m.group(1)
        # Keep only the most recent snapshot for any given day.
        if date not in by_day or k > by_day[date]:
            by_day[date] = k

    # Daily: last 14 days.
    for delta in range(KEEP_DAILY):
        d = (now - timedelta(days=delta)).strftime("%Y-%m-%d")
        if d in by_day:
            keep.add(by_day[d])

    # Weekly: last 8 Sundays.
    for delta in range(KEEP_WEEKLY):
        d = (now - timedelta(weeks=delta))
        # Anchor each week to its Sunday (ISO weekday 7).
        sunday = d - timedelta(days=d.isoweekday() % 7)
        s = sunday.strftime("%Y-%m-%d")
        if s in by_day:
            keep.add(by_day[s])

    # Monthly: last 12 first-of-month snapshots.
    for delta in range(KEEP_MONTHLY):
        ref = now.replace(day=1) - timedelta(days=delta * 30)
        first = ref.replace(day=1).strftime("%Y-%m-%d")
        # Snapshots may not run exactly on the 1st — find the earliest
        # snapshot that month and keep it.
        prefix_month = first[:7]  # "YYYY-MM"
        candidates = sorted(d for d in by_day if d.startswith(prefix_month))
        if candidates:
            keep.add(by_day[candidates[0]])

    return [k for k in keys if pat.search(k) and k not in keep]


def delete_keys(
    *,
    bucket: str,
    keys: list[str],
    endpoint_url: str | None,
    region: str,
    access_key: str,
    secret_key: str,
) -> None:
    if not keys:
        return
    import boto3

    s3 = boto3.client(
        "s3",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        endpoint_url=endpoint_url,
        region_name=region,
    )
    # delete_objects caps at 1000 keys per call.
    for i in range(0, len(keys), 1000):
        chunk = keys[i : i + 1000]
        s3.delete_objects(
            Bucket=bucket,
            Delete={"Objects": [{"Key": k} for k in chunk]},
        )
    logger.info("pruned %d expired snapshot(s)", len(keys))


# ---------- Driver --------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    p = argparse.ArgumentParser(description="DuckDB → S3 cold backup")
    p.add_argument(
        "--db",
        default=os.getenv("KRILL_DB_PATH", "data/krill_watch.duckdb"),
        help="path to the DuckDB file (default: $KRILL_DB_PATH or data/krill_watch.duckdb)",
    )
    p.add_argument(
        "--bucket",
        default=os.getenv("BACKUP_BUCKET"),
        help="S3 bucket to upload into (env: BACKUP_BUCKET)",
    )
    p.add_argument(
        "--prefix",
        default=os.getenv("BACKUP_PREFIX", "krill-watch/duckdb"),
        help="key prefix inside the bucket (env: BACKUP_PREFIX)",
    )
    p.add_argument(
        "--endpoint-url",
        default=os.getenv("BACKUP_ENDPOINT_URL"),
        help="S3 endpoint URL for non-AWS providers (B2: https://s3.eu-central-003.backblazeb2.com)",
    )
    p.add_argument(
        "--region",
        default=os.getenv("BACKUP_REGION", "auto"),
        help="bucket region (env: BACKUP_REGION; default: auto)",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="export + tar + retention-plan, but skip the upload + delete",
    )
    args = p.parse_args(argv)

    if not args.bucket:
        p.error("BACKUP_BUCKET is required (--bucket or env)")

    access_key = os.getenv("BACKUP_ACCESS_KEY_ID") or ""
    secret_key = os.getenv("BACKUP_SECRET_ACCESS_KEY") or ""
    if not args.dry_run and (not access_key or not secret_key):
        p.error("BACKUP_ACCESS_KEY_ID + BACKUP_SECRET_ACCESS_KEY required for upload")

    db_path = Path(args.db)
    if not db_path.exists():
        logger.error("db not found: %s", db_path)
        return 1

    now = datetime.now(UTC)
    stamp = now.strftime("%Y-%m-%d_%H%M%S")
    tarball_size = 0

    with tempfile.TemporaryDirectory(prefix="krill_backup_") as tmp:
        tmp_path = Path(tmp)
        export_dir = tmp_path / f"export_{stamp}"
        tarball = tmp_path / f"{stamp}.tar.gz"

        export_database(db_path, export_dir)
        make_tarball(export_dir, tarball)
        tarball_size = tarball.stat().st_size

        if args.dry_run:
            logger.info("[dry-run] would upload %s → s3://%s/%s/%s",
                        tarball, args.bucket, args.prefix, tarball.name)
        else:
            upload_object(
                local_path=tarball,
                bucket=args.bucket,
                key=f"{args.prefix}/{tarball.name}",
                endpoint_url=args.endpoint_url,
                region=args.region,
                access_key=access_key,
                secret_key=secret_key,
            )

    # Retention pass — every run, not just on success.
    if args.dry_run:
        logger.info("[dry-run] skipping retention pass")
        return 0

    existing = list_existing_keys(
        bucket=args.bucket,
        prefix=args.prefix,
        endpoint_url=args.endpoint_url,
        region=args.region,
        access_key=access_key,
        secret_key=secret_key,
    )
    expired = keys_to_delete(existing, now)
    if expired:
        delete_keys(
            bucket=args.bucket,
            keys=expired,
            endpoint_url=args.endpoint_url,
            region=args.region,
            access_key=access_key,
            secret_key=secret_key,
        )
    else:
        logger.info("no snapshots to prune (kept %d)", len(existing))

    # Write status sentinel so /api/health can surface freshness without
    # talking to S3 from the request path. Best-effort: the backup succeeded
    # whether or not we manage to write this file.
    try:
        status_path = write_status(
            db_path,
            bucket=args.bucket,
            key=f"{args.prefix}/{stamp}.tar.gz",
            size_bytes=tarball_size,
            snapshots_kept=max(len(existing) - len(expired), 1),
            snapshots_pruned=len(expired),
            ts=now,
        )
        logger.info("status sentinel written: %s", status_path)
    except OSError as exc:
        logger.warning("could not write backup status sentinel: %s", exc)

    return 0


if __name__ == "__main__":
    sys.exit(main())
