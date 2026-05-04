#!/usr/bin/env python3
"""Restore a DuckDB snapshot from S3-compatible storage.

Counterpart to ``backup_duckdb.py``. Downloads the requested object,
extracts the tarball, and runs ``IMPORT DATABASE`` into a fresh DuckDB
file. The restore writes to a NEW path by default so we never accidentally
clobber a running production DB.

Typical use:

* Disaster recovery — a fly volume is corrupted; spin up a fresh machine,
  ``python scripts/restore_duckdb.py --key krill-watch/duckdb/2026-04-30_022000.tar.gz --out /var/lib/krill-watch/krill_watch.duckdb`` then restart uvicorn.
* Investigation — produce a read-only snapshot from a specific date for a
  weekly review without touching live state.

The restore step intentionally requires the explicit ``--out`` path: a
pyttest invocation in CI will fail-fast rather than overwrite something.
"""
from __future__ import annotations

import argparse
import logging
import os
import sys
import tarfile
import tempfile
from pathlib import Path

logger = logging.getLogger("restore_duckdb")


def download_object(
    *,
    bucket: str,
    key: str,
    dest: Path,
    endpoint_url: str | None,
    region: str,
    access_key: str,
    secret_key: str,
) -> None:
    import boto3

    s3 = boto3.client(
        "s3",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        endpoint_url=endpoint_url,
        region_name=region,
    )
    dest.parent.mkdir(parents=True, exist_ok=True)
    s3.download_file(bucket, key, str(dest))
    logger.info("downloaded s3://%s/%s -> %s", bucket, key, dest)


def import_database(export_dir: Path, out_db: Path) -> None:
    import duckdb

    if out_db.exists():
        raise SystemExit(
            f"refusing to overwrite existing DB at {out_db} — pass a fresh --out path"
        )
    out_db.parent.mkdir(parents=True, exist_ok=True)
    logger.info("creating fresh DB at %s", out_db)
    con = duckdb.connect(str(out_db))
    try:
        con.execute(f"IMPORT DATABASE '{export_dir.as_posix()}'")
        logger.info("imported tables from %s", export_dir)
    finally:
        con.close()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    p = argparse.ArgumentParser(description="Restore a DuckDB snapshot from S3")
    p.add_argument("--key", required=True, help="object key inside the bucket")
    p.add_argument(
        "--bucket",
        default=os.getenv("BACKUP_BUCKET"),
        help="S3 bucket (env: BACKUP_BUCKET)",
    )
    p.add_argument("--out", required=True, help="path to the new DuckDB file")
    p.add_argument(
        "--endpoint-url",
        default=os.getenv("BACKUP_ENDPOINT_URL"),
        help="S3 endpoint URL for non-AWS providers",
    )
    p.add_argument("--region", default=os.getenv("BACKUP_REGION", "auto"))
    args = p.parse_args(argv)

    if not args.bucket:
        p.error("BACKUP_BUCKET is required (--bucket or env)")

    access_key = os.getenv("BACKUP_ACCESS_KEY_ID") or ""
    secret_key = os.getenv("BACKUP_SECRET_ACCESS_KEY") or ""
    if not access_key or not secret_key:
        p.error("BACKUP_ACCESS_KEY_ID + BACKUP_SECRET_ACCESS_KEY required")

    with tempfile.TemporaryDirectory(prefix="krill_restore_") as tmp:
        tmp_path = Path(tmp)
        tarball = tmp_path / "snapshot.tar.gz"
        download_object(
            bucket=args.bucket,
            key=args.key,
            dest=tarball,
            endpoint_url=args.endpoint_url,
            region=args.region,
            access_key=access_key,
            secret_key=secret_key,
        )
        with tarfile.open(tarball, "r:gz") as tf:
            tf.extractall(tmp_path)
        # The tarball wraps a single top-level directory `export_<stamp>`.
        candidates = [d for d in tmp_path.iterdir() if d.is_dir() and d.name.startswith("export_")]
        if not candidates:
            logger.error("could not locate export_<stamp> dir inside the tarball")
            return 1
        export_dir = candidates[0]
        import_database(export_dir, Path(args.out))

    logger.info("restore complete; new DB at %s", args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
