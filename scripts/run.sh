#!/usr/bin/env bash
# Entrypoint for cron on Linux/macOS: one sync run, output goes to logs/sync.log.
set -u
cd "$(dirname "$0")/.." || exit 1

mkdir -p logs
LOG=logs/sync.log

echo "===== $(date '+%Y-%m-%d %H:%M:%S') =====" >> "$LOG"
node src/sync.js >> "$LOG" 2>&1
status=$?
echo "exit=$status" >> "$LOG"

# keep the log from growing forever
tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
exit "$status"
