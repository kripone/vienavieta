// Fona darbi: portālu ievākšana, dublikāti, komplektācijas, paziņojumi, IndexNow, sērijas.
// Palaiž vai nu pats web serveris (src/instrumentation.ts), vai atsevišķs Render worker (scripts/worker.ts),
// lai ievākšana (Playwright) nebremzētu vietni (2026-12-11). Web serverī izslēdz ar BACKGROUND_JOBS=off.

// Režīmi (vides mainīgais BACKGROUND_JOBS, 2026-12-19):
//   all (noklusējums) – visi darbi; off – neviens;
//   light – viss, izņemot ievākšanu un atvērto datu ielādi (web serveris, kad ievākšana notiek citur);
//   crawl – tikai ievākšana (visi portāli, salonu plūsmas, VZD, ģeokodēšana) + atvērtie dati (mājas dators / worker).
export type JobMode = "all" | "light" | "crawl";
export function jobMode(): JobMode | null {
  const v = (process.env.BACKGROUND_JOBS ?? "all").toLowerCase();
  if (v === "off") return null;
  return v === "light" || v === "crawl" ? v : "all";
}

export async function startBackgroundJobs(mode: JobMode = jobMode() ?? "all") {
  console.log("[fona darbi] režīms:", mode);
  if (mode !== "light") {
    // portālu ievākšana fonā (izslēdzama ar SS_CRAWL=off; izstrādē ieslēdz ar SS_CRAWL=on)
    const { startSsCrawler } = await import("./importers/ss-scheduler");
    startSsCrawler();
    // Chromium (ievākšana) – zemākā CPU prioritāte, lai apmeklētāju pieprasījumi ir pirmie (2026-12-19)
    (await import("./importers/browser-util")).startChromiumRenice();
    // atvērtie dati īpašuma atskaitei: GTFS pieturas, energosertifikāti, OSM objekti tuvumā (src/lib/open-data-sync.ts)
    const { startOpenDataSync } = await import("./open-data-sync");
    startOpenDataSync();
    // attālumi līdz pieturai/skolai/… un energoklase meklēšanas filtriem (src/lib/nearby-sync.ts)
    (await import("./nearby-sync")).startNearbySync();
  }
  if (mode === "crawl") return;
  (await import("./maintenance")).scheduleVacuumFull();
  setTimeout(() => void import("./maintenance").then((m) => m.reopenStaleApPhotos().then(() => m.apBatteryFromUrl())), 3 * 60_000).unref?.();
  if (mode === "light") {
    // ģeokodēšana paliek serverī (Google atslēga ir tikai Render vidē); ievācējs bez atslēgas to izlaiž
    const { geocodePending, geocodeRetryFailed, geocodingEnabled } = await import("./geocode");
    if (geocodingEnabled()) {
      setInterval(async () => {
        const g = await geocodePending(40).catch((e) => (console.error("Ģeokodēšana:", e), null));
        if (g && (g.done || g.errors)) console.log("Ģeokodēšana:", JSON.stringify(g));
        if (g && !g.done) await geocodeRetryFailed(20).catch((e) => console.error("Ģeokodēšana (2.):", e));
      }, 60_000);
    }
  }
  // jaunas komplektācijas no portāliem: saglabā un aktivizē automātiski (src/lib/trims-db.ts)
  const { startTrimSync } = await import("./trims-db");
  startTrimSync();
  // acīmredzamie dublikāti (atkārtoti ielikti sludinājumi) – 2 min pēc starta, tad ik stundu
  const { groupExactDuplicates, normalizeBodies } = await import("./dedupe");
  const { fixCityPlaces } = await import("./city-places");
  const dedupe = async () => {
    // apkaimes pēc koordinātām / „tikai pilsēta” (nevis „Centrs”) – pirms dublikātiem, jo tie grupē pēc pilsētas
    // ieslēdz ar CITY_PLACES=on: pirmā kārta pārvieto desmitiem tūkstošu ierakstu, un 1 GB datubāzes diskam pietrūka vietas (WAL)
    if (process.env.CITY_PLACES === "on") await fixCityPlaces().then((r) => r.moved && console.log("Vietas precizētas:", r)).catch((e) => console.error("Vietu kārta:", e));
    await groupExactDuplicates().then((r) => (r.vehicles || r.properties) && console.log("Dublikāti sagrupēti:", r)).catch((e) => console.error("Dublikātu kārta:", e));
    await normalizeBodies().then((n) => n && console.log("Virsbūves tips no modeļa:", n)).catch((e) => console.error("Virsbūvju kārta:", e));
  };
  setTimeout(() => { void dedupe(); setInterval(() => void dedupe(), 60 * 60_000); }, 2 * 60_000);
  // IndexNow: reizi dienā paziņo Bing par jaunām sitemap lapām (izslēdzams ar INDEXNOW=off)
  // paziņojumi (saglabātās meklēšanas, cenu kritumi) reizi stundā – serverī, nevis caur GitHub Actions
  const { startNotifyLoop } = await import("./notify-scheduler");
  startNotifyLoop();
  const { startIndexNowDaily } = await import("./indexnow");
  startIndexNowDaily();
  // elektroauto WLTP nobraukums filtram (src/content/ev-range.ts) – 3 min pēc starta, tad ik stundu
  const { startEvRangeSync } = await import("./ev-range-sync");
  startEvRangeSync();
  // Vecās sēriju vērtības (portālu saīsinājumi) → mūsu SERIES; idempotents, pēc normalizēšanas neko nedara
  import("./series-stats").then((m) => m.normalizeStoredSeries()).catch((e) => console.error("[series]", e));
}
