#!/bin/bash
# Weekly production Wikipedia enrichment fill for map-riddle.
# Copies the current tools/wiki from the production app dir into the web
# container (self-healing if the container was recreated), then runs the
# batch once. Unprocessed spots and retry-due rows (failed >= 7d,
# no_match >= 90d) are handled by the batch defaults.
#
# Operator note: this file is version-controlled in the repository at
# tools/wiki/run-prod-wiki-batch.sh. Install it as
# /home/zyuuuukak1n/wiki-batch/run-prod-wiki-batch.sh on ubuntu-ls and
# register it in the user crontab (see the 2026-12-24 release precheck memo).
set -u
LOG_DIR=/home/zyuuuukak1n/wiki-batch/logs
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/prod-weekly.log"
{
  echo "===== $(date '+%Y-%m-%d %H:%M:%S %Z') prod wiki batch start ====="
  docker run --rm -v /home/tryth/apps/map-riddle-prod:/app:ro alpine tar -cf - -C /app tools \
    | docker exec -i map-riddle-prod tar -xf - -C /var/www
  docker exec map-riddle-prod php /var/www/tools/wiki/fetch_spot_wiki_enrichments.php
  echo "exit=$?"
  echo "===== $(date '+%Y-%m-%d %H:%M:%S %Z') prod wiki batch end ====="
} >> "$LOG" 2>&1
