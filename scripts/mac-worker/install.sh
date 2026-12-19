#!/bin/bash
# Vienreizēja uzstādīšana: bash scripts/mac-worker/install.sh  (no projekta mapes Terminālī)
set -e
cd "$(dirname "$0")/../.."
REPO="$(pwd)"
NODE="$(command -v node || true)"
if [ -z "$NODE" ]; then echo "Nav Node.js. Uzstādi no https://nodejs.org (LTS) un palaid vēlreiz."; exit 1; fi
echo "Node: $NODE ($(node -v))"
if [ ! -f .env.worker ]; then
  cp scripts/mac-worker/env.worker.example .env.worker
  echo "Izveidots .env.worker – ieraksti tajā DATABASE_URL un GOOGLE_GEOCODING_KEY (sk. README), tad palaid šo skriptu vēlreiz."
  open -e .env.worker 2>/dev/null || true
  exit 0
fi
if grep -q "IELIEC_SEIT" .env.worker; then echo ".env.worker vēl nav aizpildīts."; open -e .env.worker 2>/dev/null || true; exit 1; fi
chmod +x scripts/mac-worker/start.sh
PLIST="$HOME/Library/LaunchAgents/lv.vienavieta.worker.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>lv.vienavieta.worker</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$REPO/scripts/mac-worker/start.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>60</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/vienavieta-worker.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/vienavieta-worker.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/lv.vienavieta.worker" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Worker palaists. Žurnāls: tail -f ~/Library/Logs/vienavieta-worker.log"
echo "Apturēt: launchctl bootout gui/$(id -u)/lv.vienavieta.worker"
