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
# atkārtota uzstādīšana: vecais serviss jāizlādē; bootout ir asinhrons, tāpēc gaidām un mēģinām vairākkārt
# (2026-12-19: uzreiz pēc bootout bootstrap deva „5: Input/output error”)
launchctl bootout "gui/$(id -u)/lv.vienavieta.worker" 2>/dev/null || true
ok=0
for i in 1 2 3 4 5; do
  sleep 2
  if launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null; then ok=1; break; fi
  # ja serviss joprojām ielādēts – vienkārši pārstartējam to
  if launchctl print "gui/$(id -u)/lv.vienavieta.worker" >/dev/null 2>&1; then launchctl kickstart -k "gui/$(id -u)/lv.vienavieta.worker" && ok=1 && break; fi
done
[ "$ok" = 1 ] || { echo "launchd neļāva palaist servisu"; exit 1; }
echo "Worker palaists. Žurnāls: tail -f ~/Library/Logs/vienavieta-worker.log"
echo "Apturēt: launchctl bootout gui/$(id -u)/lv.vienavieta.worker"
