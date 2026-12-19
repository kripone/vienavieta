#!/bin/bash
# VienāVietā ievākšanas worker mājas Mac datorā (2026-12-19). Palaiž launchd (lv.vienavieta.worker).
# Katrā startā: jaunākais kods no GitHub → atkarības, ja mainījušās → Chromium → worker (BACKGROUND_JOBS=crawl).
# caffeinate neļauj datoram aizmigt, kamēr worker strādā (ar aizvērtu vāku MacBook tomēr aizmieg, ja nav pieslēgts ārējais ekrāns).
cd "$(dirname "$0")/../.." || exit 1
LOG="$HOME/Library/Logs/vienavieta-worker.log"
# žurnāls ne lielāks par ~50 MB
if [ -f "$LOG" ] && [ "$(stat -f%z "$LOG")" -gt 52428800 ]; then mv "$LOG" "$LOG.old"; fi
echo "=== $(date '+%Y-%m-%d %H:%M:%S') starts ==="
if [ ! -f .env.worker ]; then echo "Nav faila .env.worker – sk. scripts/mac-worker/README.md"; sleep 600; exit 1; fi
OLD_LOCK=$(shasum package-lock.json 2>/dev/null)
git pull --ff-only -q origin main || echo "git pull neizdevās – turpinu ar esošo kodu"
if [ "$(shasum package-lock.json 2>/dev/null)" != "$OLD_LOCK" ] || [ ! -d node_modules/tsx ]; then
  echo "Atkarības mainījušās – npm ci"; npm ci --no-audit --no-fund || exit 1
fi
npx playwright install chromium >/dev/null 2>&1 || echo "Chromium uzstādīšana neizdevās"
export DOTENV_CONFIG_PATH=.env.worker NODE_ENV=production BACKGROUND_JOBS=crawl WORKER_AUTO_UPDATE=1
exec caffeinate -is nice -n 10 npm run worker
