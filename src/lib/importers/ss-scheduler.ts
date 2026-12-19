// Fona plānotājs ss.com ievākšanai portāla servera procesā (Render Starter neaizmieg).
// Ātrā kārta ik SS_QUICK_EVERY_MIN minūtes katrai sadaļai, pilnā kārta reizi SS_FULL_EVERY_HOURS stundās.
// Stāvoklis glabājas tabulā crawl_state, tāpēc pēc pārstartēšanas pilnā kārta neatkārtojas lieki.
import { db, schema } from "@/db";
import { SS_FULL_EVERY_HOURS, SS_QUICK_EVERY_MIN, SS_SECTIONS } from "../constants";
import { geocodePending, geocodeRetryFailed, geocodingEnabled } from "../geocode";
import { ensureDailySnapshot } from "../market";
import { autopliusEnabled, tickAutoplius } from "./autoplius-pages";
import { fillAutopliusDetails } from "./autoplius-details";
import { tickZip, zipEnabled } from "./zip-pages";
import { ppEnabled, tickPp } from "./pp-pages";
import { bravoEnabled, tickBravo } from "./bravo-pages";
import { vehoEnabled, tickVeho } from "./veho-pages";
import { mollerEnabled, tickMoller } from "./moller-pages";
import { toyotaEnabled, tickToyota } from "./toyota-pages";
import { wessEnabled, tickWess } from "./wess-pages";
import { city24Enabled, tickCity24 } from "./city24-pages";
import { porscheEnabled, tickPorsche } from "./porsche-pages";
import { fillCity24Details } from "./city24-details";
import { backfillBodies, backfillHouseTail, backfillMakeModel, backfillPlaceholderTitles, ensureMotoModels, forceModelRecrawl, forcePlacesRecrawl } from "./backfill";
import { crawlSection } from "./ss-pages";
import { detailRecheckPauseMs } from "../constants";
import { detailsEnabled, fillPropertyDetails, fillVehicleCities } from "./ss-details";
import { importVzdIfChanged } from "./vzd";
import { runDueFeed } from "./dealer-feed";

const g = globalThis as unknown as { ssCrawlerStarted?: boolean };

export function ssCrawlerEnabled() {
  const v = process.env.SS_CRAWL;
  return v === "on" || (process.env.NODE_ENV === "production" && v !== "off");
}

async function tick() {
  const mm = await backfillMakeModel().catch((e) => (console.error("Marku/modeļu pārrēķins neizdevās:", e), null));
  if (mm) console.log("Marku/modeļu pārrēķins:", JSON.stringify(mm));
  await backfillHouseTail().catch((e) => console.error("VZD īsās adreses:", e));
  await backfillPlaceholderTitles().catch((e) => console.error("Virsraksti bez markas:", e));
  const mo = await ensureMotoModels().catch((e) => (console.error("Moto modeļi:", e), null));
  if (mo) console.log("Moto modeļi:", JSON.stringify(mo));
  if (await forceModelRecrawl().catch(() => false)) console.log("Auto/moto pilnā kārta sākta no jauna modeļu atpazīšanai");
  if (await forcePlacesRecrawl().catch(() => false)) console.log("Īpašumu pilnā kārta sākta no jauna vietu precizēšanai");
  const bf = await backfillBodies().catch((e) => (console.error("Virsbūvju pārrēķins neizdevās:", e), null));
  if (bf) console.log("Virsbūvju pārrēķins:", JSON.stringify(bf));
  // tirgus momentuzņēmums reizi dienā (pēc 3:00 UTC, kad nakts pilnās kārtas parasti beigušās)
  if (new Date().getUTCHours() >= 3) {
    const snap = await ensureDailySnapshot().catch((e) => console.error("Tirgus momentuzņēmums neizdevās:", e));
    if (snap) console.log("Tirgus momentuzņēmums:", JSON.stringify(snap));
  }
  // īpašumu adreses → precīza vieta kartē (līdz 40 adresēm minūtē; katra tikai vienreiz)
  if (geocodingEnabled()) {
    const g = await geocodePending(40).catch((e) => (console.error("Ģeokodēšana:", e), null));
    if (g && (g.done || g.errors)) console.log("Ģeokodēšana:", JSON.stringify(g));
    // ja jaunu nav – otrais mēģinājums iepriekš neatrastajām („Skolas 19” → „Skolas iela 19”)
    if (g && !g.done) {
      const r2 = await geocodeRetryFailed(20).catch((e) => (console.error("Ģeokodēšana (2.):", e), null));
      if (r2 && (r2.tried || r2.errors)) console.log("Ģeokodēšana (2. mēģinājums):", JSON.stringify(r2));
    }
  }
  const state = new Map((await db.select().from(schema.crawlState)).map((s) => [s.name, s]));
  const now = Date.now();
  for (const section of SS_SECTIONS) {
    const st = state.get(section.key);
    const fullDue = !st?.lastFullAt || now - st.lastFullAt.getTime() > SS_FULL_EVERY_HOURS * 3600_000;
    const quickDue = !st?.lastQuickAt || now - st.lastQuickAt.getTime() > SS_QUICK_EVERY_MIN * 60_000;
    if (!fullDue && !quickDue) continue;
    const r = await crawlSection(section, fullDue ? "full" : "quick");
    const { errors, ...rest } = r;
    console.log(`ss.com ${r.mode} ${section.key}:`, JSON.stringify({ ...rest, errors: errors.slice(0, 3), errorCount: errors.length }));
    // pēc katras pilnās kārtas atgriežamies sākumā, lai pārējo sadaļu ātrās kārtas nenokavētu
    if (fullDue) return;
  }
}

export function startSsCrawler() {
  if (g.ssCrawlerStarted || !ssCrawlerEnabled() || !process.env.DATABASE_URL) return;
  g.ssCrawlerStarted = true;
  console.log("ss.com ievākšana: ieslēgta");
  (async () => {
    await new Promise((r) => setTimeout(r, 30_000)); // ļaujam serverim iesilt
    for (;;) {
      try {
        await tick();
      } catch (err) {
        console.error("ss.com ievākšana neizdevās:", err instanceof Error ? err.message : err);
      }
      await new Promise((r) => setTimeout(r, 60_000));
    }
  })();
  // salonu plūsmas: pa vienai, katra reizi DEALER_FEED.EVERY_HOURS stundās
  (async () => {
    await new Promise((r) => setTimeout(r, 120_000));
    for (;;) {
      const r = await runDueFeed().catch((e) => (console.error("Salonu plūsmas:", e instanceof Error ? e.message : e), null));
      if (r) console.log("Salona plūsma:", JSON.stringify({ ...r, errors: r.errors.slice(0, 3) }));
      await new Promise((res) => setTimeout(res, r ? 10_000 : 300_000));
    }
  })();
  // VZD darījumu atvērtie dati: pārbauda reizi 12 h, ielādē, ja datu kopa mainījusies (reizi mēnesī)
  if (process.env.VZD_IMPORT !== "off") {
    (async () => {
      await new Promise((r) => setTimeout(r, 180_000));
      for (;;) {
        try {
          const r = await importVzdIfChanged();
          if (r) console.log("VZD darījumi:", JSON.stringify(r));
        } catch (e) {
          console.error("VZD darījumi:", e instanceof Error ? e.message : e);
        }
        await new Promise((res) => setTimeout(res, 3600_000));
      }
    })();
  }
  // atsevišķa cilpa: transporta sludinājumu pilsētas no sludinājuma lapām (lēni, katra lapa vienreiz)
  if (detailsEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 90_000));
      for (;;) {
        const r = await fillVehicleCities().catch((e) => (console.error("ss.com pilsētas:", e instanceof Error ? e.message : e), null));
        if (r && (r.found || r.errors)) console.log("ss.com pilsētas:", JSON.stringify(r));
        const rp = await fillPropertyDetails().catch((e) => (console.error("ss.com ērtības:", e instanceof Error ? e.message : e), null));
        if (rp && (rp.filled || rp.errors)) console.log("ss.com ērtības:", JSON.stringify(rp));
        // tikai atkārtota atvēršana (nav jaunu sludinājumu) → garāka pauze
        const fresh = (r && !r.recheck) || (rp && !rp.recheck);
        await new Promise((res) => setTimeout(res, fresh ? 15_000 : r || rp ? detailRecheckPauseMs() : 600_000));
      }
    })();
  }
  // autoplius.lt: vieglie auto pa gadu joslām (portāla 200 lapu griesti), moto 2 joslās, kemperi;
  // katras plūsmas ātrā kārta ik quickEveryMin, pilnā reizi diennaktī (Playwright pārlūks)
  if (autopliusEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 150_000));
      for (;;) {
        const rs = await tickAutoplius().catch((e) => (console.error("autoplius.lt ievākšana:", e instanceof Error ? e.message : e), null));
        for (const r of rs ?? []) console.log(`autoplius.lt ${r.key} ${r.mode}:`, JSON.stringify({ ...r, key: undefined, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // autoplius.lt detaļas: aprīkojums un fakti no sludinājuma lapām (lēni, katra lapa vienreiz).
  // AP_DETAILS=on ieslēdz arī tad, kad lapu ievākšana (AUTOPLIUS_CRAWL) ir izslēgta.
  console.log("detaļu cilpu env:", JSON.stringify({ AP_DETAILS: process.env.AP_DETAILS ?? null, C24_DETAILS: process.env.C24_DETAILS ?? null, AUTOPLIUS_CRAWL: process.env.AUTOPLIUS_CRAWL ?? null, CITY24_CRAWL: process.env.CITY24_CRAWL ?? null }));
  if (process.env.AP_DETAILS === "on" || (autopliusEnabled() && process.env.AP_DETAILS !== "off")) {
    console.log("autoplius.lt detaļas: cilpa reģistrēta");
    (async () => {
      await new Promise((r) => setTimeout(r, 100_000));
      console.log("autoplius.lt detaļas: cilpa startēta");
      for (;;) {
        const r = await fillAutopliusDetails().catch((e) => (console.error("autoplius.lt detaļas:", e instanceof Error ? e.message : e), null));
        if (r && (r.features || r.errors)) console.log("autoplius.lt detaļas:", JSON.stringify(r));
        await new Promise((res) => setTimeout(res, r ? (r.recheck ? detailRecheckPauseMs() : 30_000) : 600_000));
      }
    })();
  }
  // city24.lv detaļas: ērtības un fakti no sludinājuma lapām (lēni, katra lapa vienreiz).
  // C24_DETAILS=on ieslēdz arī tad, kad lapu ievākšana (CITY24_CRAWL) ir izslēgta.
  if (process.env.C24_DETAILS === "on" || (city24Enabled() && process.env.C24_DETAILS !== "off")) {
    console.log("city24.lv detaļas: cilpa reģistrēta");
    (async () => {
      await new Promise((r) => setTimeout(r, 130_000));
      console.log("city24.lv detaļas: cilpa startēta");
      for (;;) {
        const r = await fillCity24Details().catch((e) => (console.error("city24.lv detaļas:", e instanceof Error ? e.message : e), null));
        if (r && (r.filled || r.errors)) console.log("city24.lv detaļas:", JSON.stringify(r));
        await new Promise((res) => setTimeout(res, r ? 30_000 : 600_000));
      }
    })();
  }
  // zip.lv: publiskais JSON API bez Cloudflare — droši var darboties arī serverī (bez pārlūka)
  if (zipEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 240_000));
      for (;;) {
        const r = await tickZip().catch((e) => (console.error("zip.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`zip.lv ${r.section} ${r.mode}:`, JSON.stringify({ ...r, section: undefined, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // pp.lv: publiskais JSON API bez Cloudflare — droši var darboties arī serverī (bez pārlūka)
  if (ppEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 300_000));
      for (;;) {
        const r = await tickPp().catch((e) => (console.error("pp.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`pp.lv ${r.section} ${r.mode}:`, JSON.stringify({ ...r, section: undefined, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // bravo-auto.lv (Inchcape): servera renderēts HTML bez Cloudflare — darbojas serverī (bez pārlūka)
  if (bravoEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 330_000));
      for (;;) {
        const r = await tickBravo().catch((e) => (console.error("bravo-auto.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`bravo-auto.lv ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // veho.lv (Mercedes-Benz dīleris): atklāts JSON API bez bot aizsardzības — darbojas serverī (bez pārlūka)
  if (vehoEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 360_000));
      for (;;) {
        const r = await tickVeho().catch((e) => (console.error("veho.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`veho.lv ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // mollerauto.lv (Audi/VW/Škoda dīleris): Magento servera HTML bez bot aizsardzības — darbojas serverī (bez pārlūka)
  if (mollerEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 390_000));
      for (;;) {
        const r = await tickMoller().catch((e) => (console.error("mollerauto.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`mollerauto.lv ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // salonu galerijas (moller, bravo): katra sludinājuma lapa vienreiz, porcijās (src/lib/importers/dealer-photos.ts)
  (async () => {
    const { dealerPhotosEnabled, fillDealerPhotos } = await import("./dealer-photos");
    if (!dealerPhotosEnabled()) return;
    const { DEALER_PHOTOS } = await import("../constants");
    await new Promise((r) => setTimeout(r, 450_000));
    for (;;) {
      const r = await fillDealerPhotos().catch((e) => (console.error("Salonu galerijas:", e instanceof Error ? e.message : e), null));
      if (r && (r.checked || r.errors)) console.log("Salonu galerijas:", JSON.stringify(r));
      await new Promise((res) => setTimeout(res, r && r.checked ? 60_000 : DEALER_PHOTOS.everyMin * 60_000));
    }
  })();
  // toyota.lv / lexus.lv (Amserv, Lexus Riga): Toyota Europe atklātais JSON API — darbojas serverī (bez pārlūka)
  if (toyotaEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 420_000));
      for (;;) {
        const r = await tickToyota().catch((e) => (console.error("toyota.lv/lexus.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`toyota+lexus ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // cars.bmwwess.lv (Wess Select): WooCommerce servera HTML — darbojas serverī (bez pārlūka)
  if (wessEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 450_000));
      for (;;) {
        const r = await tickWess().catch((e) => (console.error("cars.bmwwess.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`wess ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // city24.lv īpašumi: pa vienai sadaļai kārtā, ātrā ik CITY24_CRAWL.quickEveryMin, pilnā reizi diennaktī (Playwright pārlūks)
  if (city24Enabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 210_000));
      for (;;) {
        const r = await tickCity24().catch((e) => (console.error("city24.lv ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`city24.lv ${r.mode} ${r.section}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
  // finder.porsche.com (Porsche Center Riga Airport): Playwright pārlūks, ieslēdz ar PORSCHE_CRAWL=on
  if (porscheEnabled()) {
    (async () => {
      await new Promise((r) => setTimeout(r, 330_000));
      for (;;) {
        const r = await tickPorsche().catch((e) => (console.error("finder.porsche.com ievākšana:", e instanceof Error ? e.message : e), null));
        if (r) console.log(`porsche ${r.mode}:`, JSON.stringify({ ...r, errors: r.errors.slice(0, 3), errorCount: r.errors.length }));
        await new Promise((res) => setTimeout(res, 60_000));
      }
    })();
  }
}
