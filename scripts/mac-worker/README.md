# Ievākšana mājas Mac datorā

Web serveris (Render) strādā ar `BACKGROUND_JOBS=light` – bez ievākšanas. Visu portālu ievākšanu (Playwright/Chromium), salonu plūsmas,
VZD, ģeokodēšanu un atvērtos datus dara šis dators (`BACKGROUND_JOBS=crawl`), pieslēdzoties Render datubāzei.

1. Terminālī: `cd ~/vienavieta && bash scripts/mac-worker/install.sh` – izveido `.env.worker`.
2. `.env.worker` ieraksti `DATABASE_URL` (Render → datubāze → Connect → External, beigās `?sslmode=require`) un `GOOGLE_GEOCODING_KEY`.
3. Vēlreiz `bash scripts/mac-worker/install.sh` – uzstāda launchd servisu (startē pats pēc pārstartēšanas, atjauno kodu no GitHub katrā startā).

Žurnāls: `tail -f ~/Library/Logs/vienavieta-worker.log`. Apturēt: `launchctl bootout gui/$(id -u)/lv.vienavieta.worker`.
Ja dators ilgi izslēgts – Render vides mainīgo `BACKGROUND_JOBS` noņem (tad ievākšana atkal notiek serverī).
