// autoplius.lt vieglajiem auto sarakstu ievākšana (lietotājs apstiprināja 2026-11-11, sk. CLAUDE.md).
// Parasto HTTP pieprasījumu bloķē Cloudflare, tāpēc lapas atver ar reālu pārlūku (Playwright, chromium).
// Lasa tikai saraksta kartītes: marka/modelis, gads, cena, virsbūve, degviela, ātrumkārba, tilpums/jauda,
// nobraukums, vieta un sīktēla adrese. Sludinājumu lapas neatveram, pārdevēju tekstus un bildes nekopējam
// (sīktēli tiek rādīti no autoplius servera ar avota norādi); virsrakstu veidojam paši.
// Nomas sludinājumi (cena "Parai/Mēnesī") tiek izlaisti — ņemam tikai pārdošanas sludinājumus.
import { and, eq, inArray, isNotNull, lt, notInArray, or, isNull, ne, sql } from "drizzle-orm";
import { LEAN_ARGS, leanContext } from "./browser-util";
import { db, schema } from "@/db";
import { AP_CARS_URL, AP_DEFECTS, AP_DEFECTS_EVERY_HOURS, AUTOPLIUS_CAMPER, AUTOPLIUS_CAR_BANDS, AUTOPLIUS_DELAY_MS, AUTOPLIUS_MOTO_BANDS, EXTERNAL_TTL_DAYS } from "../constants";
import { linkDuplicate } from "../dedupe";
import { inferBody } from "../illustrations";
import { findMake, matchModel, realName, slug, variantOf, vehicleTitle, type ImportRow, type MakeRow, type ModelRow, type PlaceRow } from "./ss-rss";
import { withCrawlLock } from "./crawl-lock";
import { loadCtx } from "./ss-pages";
import { detectTrim } from "../trims";
import { detectBatteryKwh } from "../battery";

const { listings, priceHistory, crawlState } = schema;

export type ApRow = {
  link: string;
  externalId: string;
  titleRaw: string;
  price: number;
  year: number | null;
  bodyRaw: string | null;
  fuelRaw: string | null;
  gearboxRaw: string | null;
  engineL: string | null;
  powerKw: number | null;
  mileageKm: number | null;
  city: string | null;
  thumb: string | null;
  kwhRaw?: string | null;
};

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
const text = (html: string) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "Mehāniskā"/"Automātiskā" (lv) vai "Mechaninė"/"Automatinė" (lt) → mūsu katalogs. */
export function mapGearbox(v?: string | null) {
  const s = (v ?? "").toLowerCase();
  if (s.startsWith("meh") || s.startsWith("mec")) return "Manuāla";
  if (s.startsWith("aut")) return "Automāts";
  return null;
}

/** autoplius degvielas pieraksts (var būt vairākas ar " / "; lv un lt valodās) → mūsu katalogs. */
export function mapFuel(v?: string | null) {
  const s = (v ?? "").toLowerCase();
  if (!s) return null;
  if (s.includes("benz") && s.includes("elektr")) return "Hibrīds";
  if (s.startsWith("elektr")) return "Elektro";
  if (s.includes("dīzel") || s.includes("dzel") || s.includes("dyzel")) return "Dīzelis";
  if (s.includes("gāze") || s.includes("gaze") || s.includes("duj")) return "Benzīns/gāze";
  if (s.includes("benz")) return "Benzīns";
  return null;
}

const BODY_MAP: Record<string, string> = {
  // latviski
  sedans: "Sedans",
  limuzins: "Sedans",
  universalas: "Universāls",
  hecbeks: "Hečbeks",
  "visurgajejs-krosovers": "Apvidus",
  krosovers: "Apvidus",
  minivens: "Minivens",
  kupeja: "Kupeja",
  kupe: "Kupeja",
  "kabriolets-roadster": "Kabriolets",
  kabriolets: "Kabriolets",
  pikaps: "Pikaps",
  mikroautobuss: "Mikroautobuss",
  // lietuviski (lt.autoplius.lt)
  sedanas: "Sedans",
  limuzinas: "Sedans",
  hecbekas: "Hečbeks",
  visureigis: "Apvidus",
  "visureigis-krosoveris": "Apvidus",
  krosoveris: "Apvidus",
  minivenas: "Minivens",
  kabrioletas: "Kabriolets",
  "kabrioletas-roadsteris": "Kabriolets",
  pikapas: "Pikaps",
  mikroautobusas: "Mikroautobuss",
};

/** autoplius virsbūves nosaukums (saraksta kartītē zem virsraksta) → mūsu katalogs. */
export function mapBody(v?: string | null) {
  if (!v) return null;
  return BODY_MAP[slug(v)] ?? null;
}

/**
 * Izvelk saraksta kartītes no lapas HTML. Kartītes atdala pēc atverošajiem
 * <a class="announcement-item"> tagiem (iekšējo </a> ligzdošanas dēļ negriežam pēc aizverošā).
 * total: kopējais sludinājumu skaits no h1 ("Vieglie auto (2 lpp.) (2149)" → 2149) — filtrētām
 * (gadu joslu) lapām vienīgais uzticamais lapu skaita avots, jo tur lapošanas saites ir tikai
 * HTML-entītiju veidā (&amp;page_nr=) slidošā logā. lastPage: lielākais redzamais lapas numurs.
 */
export function parseListPage(html: string): { rows: ApRow[]; lastPage: number; total: number | null } {
  const opens = [...html.matchAll(/<a\b[^>]*class="announcement-item[^"]*"[^>]*>/g)];
  const rows: ApRow[] = [];
  for (let i = 0; i < opens.length; i++) {
    const tag = opens[i][0];
    const href = tag.match(/href="([^"]+)"/)?.[1] ?? "";
    if (!/autoplius\.lt\/(sludinajumi|skelbimai)\//.test(href)) continue;
    const externalId = href.match(/-(\d+)\.html/)?.[1];
    if (!externalId) continue;
    const body = html.slice(opens[i].index! + tag.length, opens[i + 1]?.index ?? html.length);

    // nomas sludinājumi (cena "Parai/Mēnesī") nav pārdošanas: izlaižam
    const pricing = body.match(/class="announcement-pricing-info">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? "";
    if (/rent-price/.test(pricing)) continue;
    const priceRaw = text(pricing.match(/<strong>([\s\S]*?)<\/strong>/)?.[1] ?? "");
    const price = Number(priceRaw.replace(/[^\d]/g, ""));
    if (!Number.isFinite(price) || price < 100 || price > 50_000_000) continue;

    const titleRaw = text(body.match(/class="announcement-title">([\s\S]*?)<\/div>/)?.[1] ?? "");
    if (!titleRaw) continue;

    // virsraksta parametri: izlaiduma gads ("2007-12") un virsbūve ("Universalas")
    const headParams = body.match(/class="announcement-title-parameters">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? "";
    const headSpans = [...headParams.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]));
    const year = Number(headSpans[0]?.match(/^(\d{4})/)?.[1] ?? href.match(/-((?:19|20)\d{2})-/)?.[1]) || null;
    const bodyRaw = headSpans[1] || null;

    // apakšējo parametru rinda: degviela, ātrumkārba, "2.0 l., 103 kW", "338 000 km", pilsēta (secība mainās)
    const paramsBlock = body.match(/class="announcement-parameters-block">([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? "";
    const spans = [...paramsBlock.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1])).filter(Boolean);
    const engineRaw = spans.find((s) => /kW(?!h)/i.test(s)) ?? null; // (?!h): "42 kWh" ir baterija, nevis jauda
    const kwhRaw = spans.find((s) => /kWh/i.test(s)) ?? null;
    const mileageRaw = spans.find((s) => /km$/i.test(s)) ?? null;
    const gearboxRaw = spans.find((s) => /^(mehāniskā|automātiskā|mechaninė|automatinė)/i.test(s)) ?? null;
    const fuelRaw = spans.find((s) => s !== engineRaw && s !== mileageRaw && s !== gearboxRaw && /(benz|dīzel|dzel|dyzel|elektr|gāze|gaze|duj)/i.test(s)) ?? null;
    const used = new Set([engineRaw, mileageRaw, gearboxRaw, fuelRaw]);
    const city = [...spans].reverse().find((s) => !used.has(s))?.replace(/,\s*(Latvija|Lietuva|Igaunija)\s*$/i, "") ?? null;

    const em = engineRaw?.match(/([\d]+(?:\.\d+)?)\s*l\.,\s*(\d+)\s*kW/i);
    const engineL = em ? em[1] : null;
    const powerNum = Number(em?.[2] ?? engineRaw?.match(/(\d+)\s*kW(?!h)/i)?.[1]) || null;
    const powerKw = powerNum && powerNum <= 1500 ? powerNum : null; // smallint; mūļķības tipa "65535 kW" laužot ierakstu apturēja visu lapu
    const mileageNum = Number(mileageRaw?.replace(/[^\d]/g, "")) || null;
    const mileageKm = mileageNum && mileageNum <= 9_999_999 ? mileageNum : null; // aizsardzība pret int4 pārplūdi (mūļķības tipa "2222222222")

    // sīktēls: no grupas bilžu serveriem — autoplius-img.dgn.lt un skelbiu-img.dgn.lt
    // (no skelbiu.lt pārpublicētie sludinājumi; rādām no turienes, neglabājam).
    // Daļa bilžu ir slinkajā ielādē: src="" un adrese ir data-src atribūtā.
    const thumb = body.match(/<img[^>]*(?:data-src|src)="(https:\/\/(?:autoplius|skelbiu)-img\.[^"]+\.(?:jpg|jpeg|webp))"/)?.[1] ?? null;

    rows.push({ link: href, externalId, titleRaw, price, year: year && year > 1900 && year < 2100 ? year : null, bodyRaw, fuelRaw, gearboxRaw, engineL, powerKw, mileageKm, city, thumb, kwhRaw });
  }
  // lapošanas saites filtrētās lapās ir HTML-entītiju veidā (&amp;page_nr=), tāpēc vispirms atškifrējam
  const plain = html.replace(/&amp;/g, "&");
  const pages = [...plain.matchAll(/[?&]page_nr=(\d+)/g)].map((m) => Number(m[1]));
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "";
  const counts = [...h1.matchAll(/\((\d[\d\s]{1,12})\)/g)].map((m) => Number(m[1].replace(/\s/g, "")));
  // pēdējā iekava h1 ir kopējais sludinājumu skaits ("Vieglie auto (2 lpp.) (2149)")
  const total = counts.length ? counts[counts.length - 1] : null;
  return { rows, lastPage: Math.max(1, ...pages), total };
}

type Ctx = { makes: MakeRow[]; models: ModelRow[]; findCity: (t: string) => PlaceRow | null };

/** Saraksta kartīte → mūsu sludinājums (virsrakstu veidojam paši no faktiem, tāpat kā ss.com). */
export function mapRow(r: ApRow, ctx: Ctx, createdAt: Date, vc: "car" | "moto" | "camper" = "car"): ImportRow | null {
  const titleSlug = slug(r.titleRaw);
  // marka: garākā kataloga marka, ar kuru sākas virsraksts ("Mercedes-Benz GLC300", "Land Rover Discovery")
  const cars = ctx.makes.filter((m) => m.vehicleClass === vc).sort((a, b) => slug(b.name).length - slug(a.name).length);
  let make = cars.find((m) => titleSlug === slug(m.name) || titleSlug.startsWith(`${slug(m.name)}-`)) ?? null;
  let modelRaw = make ? r.titleRaw.trim().slice(make.name.length).replace(/^[\s-]+/, "") : "";
  if (!make) {
    const firstWord = r.titleRaw.trim().split(/\s+/)[0] ?? "";
    make = findMake(ctx.makes, vc, firstWord);
    modelRaw = r.titleRaw.trim().slice(firstWord.length).trim();
  }
  const model = make ? matchModel(ctx.models, make.id, modelRaw, make.name) : null;
  const makeName = make?.name ?? r.titleRaw.trim().split(/\s+/)[0] ?? "";
  const modelName = model?.name ?? modelRaw;
  const fuel = mapFuel(r.fuelRaw);
  const trim = vc === "car" ? detectTrim(make?.name, r.titleRaw) : null;
  // akumulators: sarakstā atsevišķs lauks („100 kWh”), arī adresē „…-100-kwh-…” / „…-64-8-kwh-…” (2026-12-19)
  const batteryKwh = detectBatteryKwh(fuel, r.titleRaw, r.kwhRaw, r.link.replace(/-(\d{2,3})-(\d)-kwh-/i, "-$1.$2-kwh-").replace(/-/g, " "));
  const title = vehicleTitle(makeName, modelName, r.engineL, fuel, r.year, vc, { variant: model ? variantOf(model.name, modelRaw) : null, trim, kwh: batteryKwh });
  if (!title) return null;
  const city = r.city ? ctx.findCity(r.city) : null;
  return {
    kind: "vehicle",
    status: "active",
    source: "autoplius.lt",
    externalUrl: r.link,
    externalId: r.externalId,
    externalThumbUrl: r.thumb,
    title: title.slice(0, 120),
    vehicleClass: vc,
    makeId: make?.id ?? null,
    modelId: model?.id ?? null,
    makeText: make ? null : realName(makeName) || null,
    modelText: model ? null : realName(modelRaw) || null,
    trim,
    batteryKwh,
    year: r.year,
    mileageKm: r.mileageKm,
    engineL: r.engineL,
    powerKw: r.powerKw,
    fuel,
    gearbox: mapGearbox(r.gearboxRaw),
    body: vc === "car" ? mapBody(r.bodyRaw) ?? inferBody(modelName) ?? inferBody(modelRaw) : null,
    price: r.price,
    placeId: city?.id ?? null,
    lat: city ? city.lat + (Math.random() - 0.5) * 0.01 : null,
    lon: city ? city.lon + (Math.random() - 0.5) * 0.02 : null,
    geoPrecision: city ? "place" : null,
    createdAt,
    updatedAt: new Date(),
  };
}

export type CrawlResult = { mode: "quick" | "full"; pages: number; rows: number; created: number; updated: number; priceChanged: number; duplicates: number; removed: number; errors: string[]; ms: number };

/** Saglabā vienas lapas kartītes: jaunos ievieto, esošajiem atjauno cenu un "redzēts" laiku. */
async function saveRows(apRows: ApRow[], ctx: Ctx, res: CrawlResult, mode: "quick" | "full", vc: "car" | "moto" | "camper") {
  const now = new Date();
  // pilnajā kārtā atrastie ir vecāki sludinājumi: lai neaizsprosto "jaunākos", ienākšanas laiks diennakti agrāk
  const createdAt = mode === "full" ? new Date(now.getTime() - 86_400_000) : now;
  const mapped = apRows.map((r) => mapRow(r, ctx, createdAt, vc)).filter((x): x is ImportRow => Boolean(x));
  const byId = new Map(mapped.map((m) => [m.externalId!, m]));
  if (!byId.size) return;
  const existing = await db
    .select({ id: listings.id, externalId: listings.externalId, price: listings.price, status: listings.status, thumb: listings.externalThumbUrl, makeId: listings.makeId, modelId: listings.modelId, placeId: listings.placeId, fuel: listings.fuel, powerKw: listings.powerKw, trim: listings.trim, batteryKwh: listings.batteryKwh, title: listings.title })
    .from(listings)
    .where(and(eq(listings.source, "autoplius.lt"), inArray(listings.externalId, [...byId.keys()])));
  const seen = new Set<string>();
  const touch: string[] = [];
  for (const e of existing) {
    seen.add(e.externalId!);
    const row = byId.get(e.externalId!)!;
    if (e.status === "hidden") continue; // paslēpis moderators: neaiztiekam
    const better = (row.makeId && !e.makeId) || (row.modelId && !e.modelId);
    const newPlace = row.placeId && !e.placeId;
    const newSpecs = (!e.fuel && row.fuel) || (!e.powerKw && row.powerKw); // piem., EV degviela/jauda, ko vecais parsētājs laida garām
    const newTrim = row.trim && row.trim !== e.trim;
    const newBattery = row.batteryKwh != null && row.batteryKwh !== e.batteryKwh;
    // virsraksta formāts mainīts (vehicleTitle) → atjaunojam; ja komplektācija zināma tikai no agrāka avota, virsrakstu neaiztiekam
    const newTitle = !!row.title && row.title !== e.title && (!!row.trim || !e.trim);
    if (e.price !== row.price || e.status === "deleted" || e.thumb !== row.externalThumbUrl || better || newPlace || newSpecs || newTrim || newBattery || newTitle) {
      await db
        .update(listings)
        .set({
          price: row.price,
          status: "active",
          externalThumbUrl: row.externalThumbUrl,
          updatedAt: now,
          // sīktēls mainījies → pārdevējs pārlicis bildes, vecās galerijas adreses atdod 410; atveram lapu vēlreiz (2026-12-19)
          ...(e.thumb && row.externalThumbUrl && e.thumb !== row.externalThumbUrl ? { detailCheckedAt: null } : {}),
          ...(e.price !== row.price ? { firstPrice: sql`coalesce(${listings.firstPrice}, ${e.price})` } : {}),
          ...(newPlace ? { placeId: row.placeId, lat: row.lat, lon: row.lon, geoPrecision: "place" } : {}),
          ...(better ? { makeId: row.makeId, modelId: row.modelId, makeText: row.makeText, modelText: row.modelText, title: row.title, body: row.body } : {}),
          ...(newSpecs ? { fuel: row.fuel, powerKw: row.powerKw, title: row.title } : {}),
          ...(newTrim ? { trim: row.trim } : {}),
          ...(newBattery ? { batteryKwh: row.batteryKwh } : {}),
          ...(newTitle ? { title: row.title } : {}),
        })
        .where(eq(listings.id, e.id));
      if (e.price !== row.price) {
        await db.insert(priceHistory).values({ listingId: e.id, price: row.price });
        res.priceChanged++;
      }
    } else touch.push(e.id);
    res.updated++;
  }
  if (touch.length) await db.update(listings).set({ updatedAt: now }).where(inArray(listings.id, touch));
  const fresh = [...byId.values()].filter((r) => !seen.has(r.externalId!));
  if (fresh.length) {
    const ins = await db.insert(listings).values(fresh).onConflictDoNothing().returning({ id: listings.id, price: listings.price });
    if (ins.length) await db.insert(priceHistory).values(ins.map((i) => ({ listingId: i.id, price: i.price })));
    res.created += ins.length;
    for (const i of ins) if (await linkDuplicate(i.id).catch(() => null)) res.duplicates++;
  }
}

/** Ievākšanas mērķis: viena valoda/plūsma ar savu crawl_state atslēgu un lapas adresi. */
export type ApTarget = { key: string; url: string; vc: "car" | "moto" | "camper"; quickPages: number; maxPages: number; quickEveryMin: number; fullEveryHours: number };

/** Plūsmas, kuras ievācam: vieglie auto pa gadu joslām (portāla lapošanas griesti 200 lapas /
 *  ~4000 sludinājumi — sk. constants.ts), motocikli divās joslās, kemperi viena plūsma.
 *  Tikai lv.autoplius.lt: LT valodas versija ir tā pati datubāze ar tiem pašiem sludinājumu ID. */
export const AP_TARGETS: ApTarget[] = [...AUTOPLIUS_CAR_BANDS, ...AUTOPLIUS_MOTO_BANDS, AUTOPLIUS_CAMPER];

const pageUrl = (t: ApTarget, n: number) => (n <= 1 ? t.url : `${t.url}${t.url.includes("?") ? "&" : "?"}page_nr=${n}`);

/**
 * Viena kārta vienai plūsmai. "quick": pirmās target.quickPages lapas (jaunie un cenu maiņas).
 * "full": līdz target.maxPages lapām; beigās ilgi neredzētie tiek paslēpti (sk. EXTERNAL_TTL_DAYS).
 */
/** Pilnās kārtas rezultāts: resumeFrom = lapa, no kuras turpināt, ja kārta pārtrūka (portāls bloķēja vairākas lapas pēc kārtas). */
export type ApResult = CrawlResult & { skipped?: number[]; resumeFrom?: number; startPage?: number; at?: string };

export async function crawlAutoplius(mode: "quick" | "full", target: ApTarget = AP_TARGETS[0], fetchHtml: (url: string) => Promise<string> = browserFetch, delayMs = AUTOPLIUS_DELAY_MS, startPage = 1): Promise<ApResult> {
  const started = new Date();
  const res: ApResult = { mode, pages: 0, rows: 0, created: 0, updated: 0, priceChanged: 0, duplicates: 0, removed: 0, errors: [], ms: 0, skipped: [], startPage, at: started.toISOString() };
  const fullCtx = await loadCtx();
  const ctx: Ctx = { makes: fullCtx.makes, models: fullCtx.models, findCity: fullCtx.findCity };
  let last: number = mode === "quick" ? target.quickPages : target.maxPages;
  let failsInRow = 0;
  let skippedInRow = 0;
  // turpinot pārtrūkušu kārtu, lapu skaitu (no kopējā skaita) uzzinām no 1. lapas, tāpēc sākam ar to
  if (mode === "full" && startPage > 1) {
    try {
      const first = parseListPage(await fetchHtml(pageUrl(target, 1)));
      if (first.total) last = Math.min(target.maxPages, Math.ceil(first.total / 20));
    } catch {
      // ja 1. lapa neielādējas, turpinām ar target.maxPages (tukša lapa apturēs)
    }
  }
  for (let n = Math.max(1, startPage); n <= last; n++) {
    try {
      const { rows, lastPage, total } = parseListPage(await fetchHtml(pageUrl(target, n)));
      res.pages++;
      res.rows += rows.length;
      await saveRows(rows, ctx, res, mode, target.vc);
      failsInRow = 0;
      skippedInRow = 0;
      if (!rows.length) break;
      // pilnajā kārtā: ja zināms kopējais sludinājumu skaits (h1), lapu skaitu rēķinām no tā
      // (20 kartītes lapā) — filtrētām joslu lapām slidošā loga saites nav uzticamas.
      if (mode === "full" && total && n === Math.max(1, startPage)) last = Math.min(target.maxPages, Math.ceil(total / 20));
      if (n >= last) break;
      // rezerves variants, ja total nav zināms: apstājamies, kad saitēs vairs nav nākamā lapas numura
      if (mode === "full" && !total && lastPage <= n) break;
    } catch (err) {
      res.errors.push(`lapa ${n}: ${(err instanceof Error ? err.message : String(err)).split("\n")[0].slice(0, 200)}`);
      failsInRow++;
      // pēdējā lapa (kopējais skaits mēdz būt par dažiem lielāks nekā lapās redzamie): beigas, nevis kļūda
      if (n >= last && res.pages > 0) break;
      if (failsInRow < 3) {
        // Cloudflare gadījumā: jauna sesija un pieaugoša pauze (10 s, 40 s), tad to pašu lapu vēlreiz
        await resetSession();
        await sleep(failsInRow === 1 ? 10_000 : 40_000);
        n--;
        continue;
      }
      // lapa neielādējas arī 3. reizi: izlaižam to un ejam tālāk (agrāk visa kārta apstājās, un dziļākās lapas netika atjaunotas)
      failsInRow = 0;
      res.skipped!.push(n);
      if (++skippedInRow >= 3) {
        // vairākas lapas pēc kārtas bloķētas: apstājamies, nākamā kārta turpinās no šīs vietas
        res.resumeFrom = n + 1;
        break;
      }
      await resetSession();
      await sleep(60_000);
      continue;
    }
    if (n < last) await sleep(delayMs);
  }

  if (mode === "full") {
    // pilnā kārta apklāj vienu gadu joslu (katra <200 lapu portāla griestu, sk. constants.ts).
    // Neredzētos nedzēšam pēc vienas kārtas — paslēpjam tikai tos, kas ilgāk par
    // EXTERNAL_TTL_DAYS nav redzēti nevienā kārtā — avotā izdzēstie vairs neparādās sarakstos.
    const cutoff = new Date(Date.now() - EXTERNAL_TTL_DAYS * 86_400_000);
    const stale = await db
      .update(listings)
      .set({ status: "deleted" })
      .where(and(eq(listings.source, "autoplius.lt"), eq(listings.kind, "vehicle"), eq(listings.vehicleClass, target.vc), eq(listings.status, "active"), lt(listings.updatedAt, cutoff)))
      .returning({ id: listings.id });
    res.removed = stale.length;
  }
  res.ms = Date.now() - started.getTime();

  // Pilnā kārta, kas neieguva NE VIENAS rindas (tipiski Cloudflare rate-limit), neatzīmējas kā pabeigta:
  // lastFullAt paliek vecs, tāpēc nākamā plānotā kārta to mēģinās no jauna (līdz 5 atkārtojumiem lapai).
  // Pārtrūkusi kārta (resumeFrom) arī neatzīmējas kā pabeigta: plānotājs to turpina no resumeFrom.
  const fullFailed = mode === "full" && ((res.rows === 0 && res.errors.length > 0) || res.resumeFrom != null);
  // Pilnā kārta ietver arī ātrās kārtas darbu — atzīmējam lastQuickAt, lai josla neizskatītos
  // novecojusi uzraudzībai, kamēr tā faktiski tikusi izsūknēta pilnajā režīmā.
  const set =
    mode === "full"
      ? { ...(fullFailed ? {} : { lastFullAt: started, lastQuickAt: started }), lastResult: res as unknown as Record<string, unknown> }
      : { lastQuickAt: started };
  await db.insert(crawlState).values({ name: target.key, ...set }).onConflictDoUpdate({ target: crawlState.name, set });
  return res;
}

/**
 * Bojāto auto atzīmes (2026-12-04): autoplius sarakstu kartītēs bojājumu nav, bet portāla filtrs „Defekti”
 * (has_damaged_id[ID]) dod tikai bojātos. Reizi diennaktī izejam katra defekta sarakstu (~120 lapas kopā),
 * atzīmējam atrastos (listings.defects) un, ja visi saraksti izieti pilnībā, noņemam atzīmi tiem, kuru tur vairs nav.
 * Jaunus sludinājumus atzīmē jau detaļu lapas nolasīšana (autoplius-details.ts, lauks „Defekti”).
 */
export async function crawlApDefects(fetchHtml: (url: string) => Promise<string> = browserFetch, delayMs = AUTOPLIUS_DELAY_MS) {
  const started = new Date();
  const res: CrawlResult & { marked: number; cleared: number; complete: boolean } = { mode: "full", pages: 0, rows: 0, created: 0, updated: 0, priceChanged: 0, duplicates: 0, removed: 0, errors: [], ms: 0, marked: 0, cleared: 0, complete: true };
  const fullCtx = await loadCtx();
  const ctx: Ctx = { makes: fullCtx.makes, models: fullCtx.models, findCity: fullCtx.findCity };
  const found = new Map<string, string[]>();
  for (const d of AP_DEFECTS) {
    const target: ApTarget = { key: "autoplius:defects", url: `${AP_CARS_URL}?has_damaged_id[${d.id}]=${d.id}`, vc: "car", quickPages: 1, maxPages: 200, quickEveryMin: 0, fullEveryHours: 0 };
    let last = 1;
    let fails = 0;
    for (let n = 1; n <= last; n++) {
      try {
        const { rows, total, lastPage } = parseListPage(await fetchHtml(pageUrl(target, n)));
        fails = 0;
        res.pages++;
        res.rows += rows.length;
        if (n === 1) last = Math.min(target.maxPages, total ? Math.ceil(total / 20) : lastPage);
        for (const r of rows) found.set(r.externalId, [...(found.get(r.externalId) ?? []), d.label]);
        await saveRows(rows, ctx, res, "full", "car");
        if (!rows.length) break;
      } catch (err) {
        if (n >= last && res.pages > 0 && n > 1) break; // pēdējā lapa (kopskaits mēdz būt lielāks par redzamajiem)
        if (++fails < 3) {
          await resetSession();
          await sleep(fails === 1 ? 10_000 : 40_000);
          n--;
          continue;
        }
        res.errors.push(`${d.label} lapa ${n}: ${(err instanceof Error ? err.message : String(err)).split("\n")[0].slice(0, 160)}`);
        res.complete = false;
        break; // šo defektu atstājam; pārējos turpinām
      }
      if (n < last) await sleep(delayMs);
    }
  }
  // atzīmes: viena vērtība vai vairākas ar komatu (secība kā AP_DEFECTS)
  const byLabel = new Map<string, string[]>();
  for (const [id, labels] of found) {
    const l = [...new Set(labels)].join(", ");
    byLabel.set(l, [...(byLabel.get(l) ?? []), id]);
  }
  for (const [label, ids] of byLabel) {
    for (let i = 0; i < ids.length; i += 1000) {
      const r = await db
        .update(listings)
        .set({ defects: label })
        .where(and(eq(listings.source, "autoplius.lt"), inArray(listings.externalId, ids.slice(i, i + 1000)), or(isNull(listings.defects), ne(listings.defects, label))))
        .returning({ id: listings.id });
      res.marked += r.length;
    }
  }
  // noņemam atzīmi tikai pēc pilnīgas kārtas (citādi bloķēta lapa noņemtu atzīmes īstiem bojātajiem)
  if (res.complete && found.size > 100) {
    const r = await db
      .update(listings)
      .set({ defects: null })
      .where(and(eq(listings.source, "autoplius.lt"), eq(listings.vehicleClass, "car"), isNotNull(listings.defects), notInArray(listings.externalId, [...found.keys()])))
      .returning({ id: listings.id });
    res.cleared = r.length;
  }
  res.ms = Date.now() - started.getTime();
  const set = { ...(res.complete ? { lastFullAt: started } : {}), lastQuickAt: started, lastResult: res as unknown as Record<string, unknown> };
  await db.insert(crawlState).values({ name: "autoplius:defects", ...set }).onConflictDoUpdate({ target: crawlState.name, set });
  return res;
}

export function autopliusEnabled() {
  const v = process.env.AUTOPLIUS_CRAWL;
  return v === "on" || (process.env.NODE_ENV === "production" && v !== "off");
}

/**
 * Plānotāja solis: katrai plūsmai (LV un LT) izpilda ātro vai pilno kārtu, ja pienācis laiks.
 * Atgriež izpildīto kārtu rezultātus (ar plūsmas atslēgu) vai null, ja neviena kārta nav pienākusies.
 */
export async function tickAutoplius(): Promise<(ApResult & { key: string })[] | null> {
  const out: (ApResult & { key: string })[] = [];
  // pa vienam pārlūkam visiem crawleriem, bet slēdzeni ņemam katrai plūsmai atsevišķi: starp autoplius joslām
  // tiek arī city24/wess (agrāk viens solis ar visām 24 joslām aizņēma slēdzeni stundām, un city24 stāvēja)
  for (const target of AP_TARGETS) {
    await withCrawlLock(async () => {
      const st = await db.query.crawlState.findFirst({ where: eq(crawlState.name, target.key) });
      const now = Date.now();
      const lr = (st?.lastResult ?? null) as ApResult | null;
      // pārtrūkusi pilnā kārta: turpinām no resumeFrom, bet ne ātrāk kā pēc 20 min (lai portāls „atdziest”)
      const resume = lr?.mode === "full" && lr.resumeFrom && lr.at && now - Date.parse(lr.at) - lr.ms > 20 * 60_000 ? lr.resumeFrom : 1;
      const fullDue = !st?.lastFullAt || now - st.lastFullAt.getTime() > target.fullEveryHours * 3600_000;
      const quickDue = !st?.lastQuickAt || now - st.lastQuickAt.getTime() > target.quickEveryMin * 60_000;
      if (!fullDue && !quickDue) return;
      if (fullDue && lr?.resumeFrom && resume === 1 && !quickDue) return; // gaidām atdzišanu
      try {
        out.push({ ...(await crawlAutoplius(fullDue && (resume > 1 || !lr?.resumeFrom) ? "full" : "quick", target, browserFetch, AUTOPLIUS_DELAY_MS, resume)), key: target.key });
      } finally {
        await closeBrowser().catch(() => {});
      }
    });
  }
  // bojāto saraksti: reizi diennaktī (nepabeigtu kārtu atkārto ne ātrāk kā pēc 3 h)
  if (process.env.AP_DEFECTS !== "off") {
    await withCrawlLock(async () => {
      const st = await db.query.crawlState.findFirst({ where: eq(crawlState.name, "autoplius:defects") });
      const now = Date.now();
      const due = (!st?.lastFullAt || now - st.lastFullAt.getTime() > AP_DEFECTS_EVERY_HOURS * 3600_000) && (!st?.lastQuickAt || now - st.lastQuickAt.getTime() > 3 * 3600_000);
      if (!due) return;
      try {
        const r = await crawlApDefects();
        console.log("autoplius bojātie:", JSON.stringify({ pages: r.pages, rows: r.rows, marked: r.marked, cleared: r.cleared, complete: r.complete, errors: r.errors.length }));
      } finally {
        await closeBrowser().catch(() => {});
      }
    });
  }
  return out.length ? out : null;
}

// ---------- lapu ielāde ar reālu pārlūku (Playwright) ----------

let browserPromise: Promise<import("playwright").Browser> | null = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      const { chromium } = await import("playwright");
      // headless shell (vieglāks par pilno chromium: Render starter ir tikai 512 MB, pilnais deva OOM).
      // --disable-dev-shm-usage: konteineru /dev/shm ir mazs, citādi pārlūks krīt ar atmiņas kļūdām.
      return chromium.launch({ headless: true, timeout: 30_000, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled", ...LEAN_ARGS] });
    })().catch((e) => {
      browserPromise = null;
      throw e;
    });
  }
  return browserPromise;
}

/** Aizver tikai sesiju (sīkdatnes): nākamā lapa sāk ar jaunu Cloudflare sesiju. */
async function resetSession() {
  const ctx = contextPromise;
  contextPromise = null;
  if (ctx) await ctx.then((c) => c.close()).catch(() => {});
}

/** Aizver pārlūku un sesiju pēc kārtas — atmiņa (512 MB instances) netiek turēta starp kārtām. */
export async function closeBrowser() {
  const ctx = contextPromise;
  contextPromise = null;
  if (ctx) await ctx.then((c) => c.close()).catch(() => {});
  const br = browserPromise;
  browserPromise = null;
  if (br) await br.then((b) => b.close()).catch(() => {});
}

/** Atver lapu chromium pārlūkā (apiet Cloudflare pārbaudi) un atgriež HTML. Tikai autoplius.lt adreses. */
export async function browserFetch(url: string): Promise<string> {
  if (!/(^|\.)autoplius\.lt$/.test(new URL(url).host)) throw new Error(`Nav autoplius.lt adrese: ${url}`);
  // viena kopīga konteksta "sesija": kad Cloudflare pārbaude reiz izieta, cf_clearance sīkdatne
  // darbojas arī nākamajām lapām (citādi katra lapa no jauna dabūtu pārbaudi)
  const context = await getContext();
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    // Cloudflare pārbaudei ("Mazliet uzgaidiet…") ļaujam pabeigties: gaidām kartītes, vajadzības gadījumā pārlādējam
    for (let attempt = 1; ; attempt++) {
      try {
        await page.waitForSelector("a.announcement-item", { timeout: 40_000 });
        return await page.content();
      } catch (e) {
        const title = await page.title().catch(() => "");
        if (attempt >= 3 || !/uzgaidiet|just a moment|cloudflare|autoplius/i.test(title)) {
          throw new Error(`kartītes neparādījās (lapas virsraksts: „${title.slice(0, 80)}”)`);
        }
        await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
      }
    }
  } finally {
    await page.close();
  }
}

let contextPromise: Promise<import("playwright").BrowserContext> | null = null;

async function getContext() {
  if (!contextPromise) {
    contextPromise = (async () => {
      const browser = await getBrowser();
      return leanContext(await browser.newContext({
        locale: "lv-LV",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      }));
    })().catch((e) => {
      contextPromise = null;
      throw e;
    });
  }
  return contextPromise;
}
