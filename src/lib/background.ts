// Fona darbi: portālu ievākšana, dublikāti, komplektācijas, paziņojumi, IndexNow, sērijas.
// Palaiž vai nu pats web serveris (src/instrumentation.ts), vai atsevišķs Render worker (scripts/worker.ts),
// lai ievākšana (Playwright) nebremzētu vietni (2026-12-11). Web serverī izslēdz ar BACKGROUND_JOBS=off.

export async function startBackgroundJobs() {
  // ss.com sarakstu ievākšana fonā (izslēdzama ar SS_CRAWL=off; izstrādē ieslēdz ar SS_CRAWL=on)
  const { startSsCrawler } = await import("./importers/ss-scheduler");
  startSsCrawler();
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
  // Chromium (ievākšana) – zemākā CPU prioritāte, lai apmeklētāju pieprasījumi ir pirmie (2026-12-19)
  (await import("./importers/browser-util")).startChromiumRenice();
  // atvērtie dati īpašuma atskaitei: GTFS pieturas, energosertifikāti, OSM objekti tuvumā (src/lib/open-data-sync.ts)
  const { startOpenDataSync } = await import("./open-data-sync");
  startOpenDataSync();
  // Vecās sēriju vērtības (portālu saīsinājumi) → mūsu SERIES; idempotents, pēc normalizēšanas neko nedara
  import("./series-stats").then((m) => m.normalizeStoredSeries()).catch((e) => console.error("[series]", e));
}
