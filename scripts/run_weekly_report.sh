#!/usr/bin/env bash
#
# Production weekly-report runner — designed to be invoked by cron / systemd
# timer on the krill-watch deployment VM, not from CI.
#
# Generates the rolling 7-day transhipment review against the live DuckDB
# (real GFW + AISStream data) and posts a notification to a Discord channel.
#
# Suggested crontab entry:
#     0 6 * * 1 cd /opt/krill-watch && ./scripts/run_weekly_report.sh
#
# Suggested systemd timer:
#     OnCalendar=Mon *-*-* 06:00:00
#
# Required env vars (typically set in /etc/krill-watch.env or similar):
#     KRILL_DB_PATH         — absolute path to the production DuckDB
#     KRILL_REPORT_OUT_DIR  — directory where weekly reports are written
#                             (e.g. /var/lib/krill-watch/reports — should be
#                             served behind nginx for stable URLs)
#     DISCORD_WEBHOOK_URL_REPORTS  — webhook channel for the notification
#                                     (optional; falls back silently if unset)
#
# Exit codes:
#     0  — report generated (and posted if webhook configured)
#     1  — report generation failed (see stderr)
#     2  — config missing (KRILL_DB_PATH not set)

set -euo pipefail

# --- preconditions ----------------------------------------------------------
if [[ -z "${KRILL_DB_PATH:-}" ]]; then
  echo "ERROR: KRILL_DB_PATH not set — refusing to seed synthetic data in production" >&2
  exit 2
fi

OUT_DIR="${KRILL_REPORT_OUT_DIR:-./output}"
mkdir -p "$OUT_DIR"

# --- generate ---------------------------------------------------------------
WEEK_TAG="$(date -u +%Y-W%V)"
OUT_PATH="$OUT_DIR/weekly_review_${WEEK_TAG}.html"

echo "[$(date -u +%FT%TZ)] Generating weekly review → $OUT_PATH"
DISABLE_WORKERS=1 python main.py --mode transhipment-review \
  --since 7d \
  --out "$OUT_PATH"

# --- notify (optional) ------------------------------------------------------
if [[ -n "${DISCORD_WEBHOOK_URL_REPORTS:-}" ]]; then
  PUBLIC_URL="${KRILL_REPORT_PUBLIC_URL:-file://$OUT_PATH}"
  echo "[$(date -u +%FT%TZ)] Posting to Discord: $PUBLIC_URL"
  curl -sS -H "Content-Type: application/json" -X POST \
    -d "$(cat <<JSON
{
  "content": "📊 **Weekly transhipment review** for $WEEK_TAG",
  "embeds": [{
    "title": "Open the report",
    "url": "$PUBLIC_URL",
    "color": 4886754
  }]
}
JSON
)" "$DISCORD_WEBHOOK_URL_REPORTS" || echo "WARNING: Discord post failed (non-fatal)" >&2
fi

echo "[$(date -u +%FT%TZ)] OK"
