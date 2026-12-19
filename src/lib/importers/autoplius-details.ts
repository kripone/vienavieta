// autoplius.lt sarakstu kartītēs nav aprīkojuma, krāsas un daļas fakto, tāpēc katru sludinājuma lapu
// atveram vienu reizi un nolasām TIKAI strukturētos laukus: parametru rindas (Ātrumkārba, Krāsa,
// Virsbūves tips, Tehniskā apskate, kopš 2026-12-18 arī pārējie publiskie tehniskie lauki – apTech) un aprīkojuma grupas (feature-row). Pārdevēja aprakstu neglabājam – no tā
// nolasām tikai konkrētus faktus (seller-facts.ts) un komplektāciju (lietotājs atļāva 2026-12-08).
// Izslēdz ar AP_DETAILS=off.
import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { LEAN_ARGS, leanContext } from "./browser-util";
import { chromium, type Browser } from "playwright";
import { db, schema } from "@/db";
import { AP_DEFECTS, AP_TECH_AT, BODY_TYPES, DETAIL_RECHECK_BATCH } from "../constants";
import { detectSellerFacts } from "../seller-facts";
import { detectTrim } from "../trims";
import { mapBody } from "./autoplius-pages";

const { listings, makes } = schema;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const AP_DETAILS_PER_TICK = 25;
const AP_DETAIL_DELAY_MS = 1500;

const decode = (s: string) =>
  s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, " ").trim();

/** Parametru rindas (label = value) un aprīkojuma grupas no autoplius sludinājuma lapas. */
export function parseApDetails(html: string) {
  const opts: Record<string, string> = {};
  const seg = html.match(/class="announcement-parameters-content"([\s\S]{0,30000})/)?.[1] ?? "";
  for (const m of seg.matchAll(/class="parameter-label"[^>]*>([\s\S]*?)<\/[\s\S]{0,400}?class="parameter-value[^"]*"[^>]*>([\s\S]*?)<\//g)) {
    const k = decode(m[1]);
    const v = decode(m[2]);
    if (k && v && !opts[k]) opts[k] = v;
  }
  // aprīkojums: feature-row = grupas virsraksts (feature-label) + elementi (feature-item)
  const features: string[] = [];
  for (const r of html.matchAll(/class="feature-row"([\s\S]*?)(?=class="feature-row"|$)/g)) {
    const group = decode(r[1].match(/class="feature-label"[^>]*>([\s\S]*?)<\//)?.[1] ?? "");
    if (!group) continue;
    for (const it of r[1].matchAll(/class="feature-item"[^>]*>([\s\S]*?)<\//g)) {
      const v = decode(it[1]);
      if (v) features.push(`${group}|${v}`);
    }
  }
  const gearRaw = opts["Ātrumkārba"] ?? opts["Ātrumkārbas tips"] ?? opts["Pavarų dėžė"] ?? "";
  const gearbox = /autom/i.test(gearRaw) ? "Automāts" : /mehān|manu|mechan/i.test(gearRaw) ? "Manuāla" : null;
  // Krāsas: LV lapās lauks "Krāsa", LT lapās "Spalva"; vērtības nāk abās valodās jaukti
  // (piem., "Juoda / grafito" vai "Melna, metālika") — tāpēc kartējam pirmo vārdu uz mūsu katalogu.
  const colorRaw = (opts["Krāsa"] ?? opts["Spalva"] ?? "").split(/[\s/,]+/)[0]?.toLowerCase() ?? "";
  const color = colorRaw ? apColor(colorRaw) : null;
  const bodyRaw = opts["Virsbūves tips"] ?? opts["Kėbulo tipas"] ?? "";
  const body = (BODY_TYPES.car as readonly string[]).find((b) => b.toLowerCase() === bodyRaw.toLowerCase()) ?? mapBody(bodyRaw);
  // tehniskā apskate: "09.2027" vai "2027-09" → glabājam vienotā formātā "09.2027"
  // LV lapās gan „Tehniskā apskate”, gan „Tehniskā skate līdz” (vērtība „2028-12”)
  const inspRaw = pick(opts, /^(tehniskā (ap)?skate|techninė apžiūra)/i);
  const inspLv = inspRaw.match(/^(\d{2})\.(\d{4})$/);
  const inspIso = inspRaw.match(/^(\d{4})-(\d{2})$/);
  const inspectionUntil = inspLv ? inspLv[0] : inspIso ? `${inspIso[2]}.${inspIso[1]}` : null;
  // Galerijas bilžu adreses (rādām no grupas serveriem autoplius-img/skelbiu-img, neglabājam):
  // lielā versija ir data-big atribūtā; rezervē og:image metas.
  const IMG = String.raw`https:\/\/(?:autoplius|skelbiu)-img\.[^"]+\.(?:jpg|jpeg|webp)`;
  const photos: string[] = [];
  for (const m of html.matchAll(new RegExp(`data-big="(${IMG})"`, "g"))) photos.push(m[1]);
  if (!photos.length) for (const m of html.matchAll(new RegExp(`<meta property="og:image" content="(${IMG})"`, "g"))) photos.push(m[1]);
  // bojājumi: „Defekti” (LV) / „Defektai” (LT); „Nesists” / „Nedaužtas” = nav bojājumu
  const defRaw = opts["Defekti"] ?? opts["Defektai"] ?? "";
  const defects = defRaw ? apDefects(defRaw) : null;
  // apraksts: autoplius latviskais tulkojums un oriģināls (LT/RU) – tikai faktu nolasīšanai
  const desc = [
    html.match(/class="announcement-description[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1],
    html.match(/<template class="js-comment-original-html">([\s\S]*?)<\/template>/)?.[1],
  ].filter(Boolean).map((x) => decode(x!.replace(/<br\s*\/?>/gi, " "))).join(" \n ").slice(0, 6000);
  return { desc, gearbox, color, body, inspectionUntil, defects, ...apTech(opts), ...apConsumption(html), features: [...new Set(features)].slice(0, 150), photos: [...new Set(photos)].slice(0, 30) };
}

/** Degvielas patēriņš l/100 km – tikai, ja autoplius bloku atzīmējis „Ražotāja dati” (manufacturer-data-badge),
 *  nevis pārdevēja ievadītu (lietotājs 2026-12-18). Vērtības: fuel_cons_urban / extra_urban / combined. */
export function apConsumption(html: string) {
  const empty = { fuelCity: null, fuelHighway: null, fuelCombined: null } as { fuelCity: string | null; fuelHighway: string | null; fuelCombined: string | null };
  const box = html.match(/class="announcement-content-title"[^>]*>([\s\S]{0,600}?)<\/div>\s*<div class="consumption-parameters">([\s\S]{0,4000}?)(?=class="announcement-content-box"|$)/);
  if (!box || !/manufacturer-data-badge/.test(box[1]) || !/l\/100/i.test(box[1])) return empty;
  const val = (key: string) => {
    const v = box[2].match(new RegExp(`consumption-paramter-icon-${key}"[\\s\\S]{0,400}?class="consumption-parameter"[^>]*>\\s*([\\d]+(?:[.,]\\d+)?)`))?.[1];
    const n = v ? Number(v.replace(",", ".")) : NaN;
    return n > 0 && n < 50 ? n.toFixed(1) : null;
  };
  return { fuelCity: val("fuel_cons_urban"), fuelHighway: val("fuel_cons_extra_urban"), fuelCombined: val("fuel_cons_combined") };
}

/** Pirmā vērtība, kuras nosaukums (LV vai LT lapā) atbilst izteiksmei. */
const pick = (opts: Record<string, string>, re: RegExp) => Object.entries(opts).find(([k]) => re.test(k))?.[1] ?? "";
const num = (s: string) => { const n = Number(s.replace(/\s/g, "").match(/\d+/)?.[0]); return Number.isFinite(n) && n > 0 ? n : null; };

/** Valsts nosaukums (LV vai LT, autoplius) → ISO kods (COUNTRY_NAMES). */
const COUNTRY_RE: [string, RegExp][] = [
  ["LT", /^(lietuva)$/], ["LV", /^(latvija)$/], ["EE", /^(igaunija|estija)$/], ["PL", /^(polija|lenkija)$/],
  ["DE", /^(vācija|vokietija)$/], ["NL", /^(nīderlande|holande|nyderlandai|olandija)$/], ["BE", /^(beļģija|belgija)$/],
  ["FR", /^(francija|prancūzija)$/], ["IT", /^(itālija|italija)$/], ["ES", /^(spānija|ispanija)$/], ["CH", /^(šveice|šveicarija)$/],
  ["AT", /^(austrija)$/], ["DK", /^(dānija|danija)$/], ["SE", /^(zviedrija|švedija)$/], ["NO", /^(norvēģija|norvegija)$/],
  ["FI", /^(somija|suomija)$/], ["GB", /^(lielbritānija|anglija|didžioji britanija|jungtinė karalystė)$/], ["IE", /^(īrija|airija)$/],
  ["LU", /^(luksemburga|liuksemburgas)$/], ["CZ", /^(čehija|čekija)$/], ["US", /^(asv|jav|amerikas savienotās valstis)$/],
  ["CA", /^(kanāda|kanada)$/], ["JP", /^(japāna|japonija)$/], ["KR", /^(dienvidkoreja|pietų korėja)$/],
];

/** Publiskie tehniskie lauki (lietotājs 2026-12-18): piedziņa, sēdvietas, durvis, stūre, Euro, CO₂, pašmasa, riteņi,
 *  pirmā reģistrācija un tās valsts, VIN – tikai, ja pārdevējs to rāda pilnu (nekad neatveram paslēptu). */
export function apTech(opts: Record<string, string>) {
  const driveRaw = pick(opts, /^(piedziņa|varantieji ratai)$/i).toLowerCase();
  const drive = /pilnpiedz|visi|4x4|awd/.test(driveRaw) ? "Pilnpiedziņa" : /priek/.test(driveRaw) ? "Priekšpiedziņa" : /aizmug|galin/.test(driveRaw) ? "Aizmugures" : null;
  const seatsN = num(pick(opts, /^(sēdvietu skaits|sėdimų vietų skaičius)$/i));
  const doorsRaw = pick(opts, /^(durvju skaits|durų skaičius)$/i);
  const doorsN = Math.max(0, ...(doorsRaw.match(/\d+/g) ?? []).map(Number)) || null;
  const steerRaw = pick(opts, /^(stūr|vairo)/i).toLowerCase();
  const steering = /kreis|kairė|left/.test(steerRaw) ? "left" : /lab|dešin|right/.test(steerRaw) ? "right" : null;
  const euro = pick(opts, /^(eiro|euro)/i).match(/euro\s*(\d)/i)?.[1];
  const co2N = num(pick(opts, /^co/i));
  const weightN = num(pick(opts, /^(pašmasa|nuosava masė)/i));
  const wheel = pick(opts, /^(riteņu|ratlankių)/i).match(/R\s?(\d{2})/i)?.[1];
  const regRaw = pick(opts, /^(pirmā reģistrācija|pirma registracija)$/i);
  const reg = regRaw.match(/^(\d{4})-(\d{2})/) ?? null;
  const countryRaw = pick(opts, /(reģistrācijas valsts|registracijos šalis)$/i).toLowerCase().trim();
  const vinRaw = pick(opts, /^vin/i).toUpperCase().replace(/\s/g, "");
  return {
    drive,
    seats: seatsN && seatsN < 60 ? seatsN : null,
    doors: doorsN && doorsN <= 6 ? doorsN : null,
    steering,
    euroStandard: euro ? `Euro ${euro}` : null,
    co2: co2N && co2N < 1000 ? co2N : null,
    curbWeightKg: weightN && weightN >= 300 && weightN < 30_000 ? weightN : null,
    wheelSize: wheel ? `R${wheel}` : null,
    firstRegistration: reg ? `${reg[2]}.${reg[1]}` : null,
    firstRegCountry: COUNTRY_RE.find(([, re]) => re.test(countryRaw))?.[0] ?? null,
    vin: /^[A-HJ-NPR-Z0-9]{17}$/.test(vinRaw) ? vinRaw : null,
  };
}

/** „Sists, Dzinēja defekts” → mūsu apzīmējumi (AP_DEFECTS); nezināms bojājums → „Ar defektiem”; nebojāts → null. */
export function apDefects(raw: string): string | null {
  const LT: Record<string, string> = { daužtas: "Sists", "variklio defektas": "Dzinēja defekts", "pavarų dėžės defektas": "Ātrumkārbas defekts", "po gaisro": "Pēc degšanas", "po potvynio": "Pēc plūdiem", "krušos pažeidimai": "Krusas bojājumi", "su defektais": "Ar defektiem" };
  const out = new Set<string>();
  for (const part of raw.split(/\s*[,;]\s*/).map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    if (/^(nesists|nedaužtas|nėra|nav)$/.test(part)) continue;
    out.add(AP_DEFECTS.find((d) => d.label.toLowerCase() === part)?.label ?? LT[part] ?? "Ar defektiem");
  }
  return out.size ? [...out].join(", ") : null;
}

/** autoplius krāsu pieraksti (lv/lt, pirmais vārds, mazie burti) → mūsu katalogs. Pēc saknes, jo LV lapās
 *  krāsa ir vīriešu dzimtē („Sarkans / ķiršu sarkans”, „Zils”) – agrāk tās visas kļuva par „Cita” (2026-12-18). */
const AP_COLOR_RULES: [RegExp, string][] = [
  [/^(meln|juod)/, "Melna"],
  [/^balt/, "Balta"],
  [/^(pelēk|pilk|graf)/, "Pelēka"],
  [/^(sudrab|sidabr)/, "Sudraba"],
  [/^(zil|mėlyn|tumšzil|gaišzil)/, "Zila"],
  [/^(sarkan|raudon|ķirš|bordo|vyšn)/, "Sarkana"],
  [/^(zaļ|žali)/, "Zaļa"],
  [/^(brūn|rud)/, "Brūna"],
];
export const apColor = (word: string) => AP_COLOR_RULES.find(([re]) => re.test(word))?.[1] ?? "Cita";

// Detaļu lapām sarakstu kartīšu selektora nav — tāpēc atsevišķs pārlūks bez announcement-item gaidīšanas.
let browser: Browser | null = null;

async function fetchDetail(url: string): Promise<string> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({ headless: true, timeout: 30_000, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled", ...LEAN_ARGS] });
  }
  const ctx = await leanContext(await browser.newContext({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    locale: "lv-LV",
  }));
  const page = await ctx.newPage();
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    // Sludinājums dzēsts (404/410) — tūlīt izmetam; nav jēga gaidīt selektoru vai mēģināt vēlreiz.
    if (resp && (resp.status() === 404 || resp.status() === 410)) throw new Error(`HTTP ${resp.status()}`);
    // Cloudflare pārbaudei ("Mazliet uzgaidiet…") ļaujam pabeigties: gaidām parametru/aprīkojuma bloku,
    // vajadzības gadījumā pārlādējam (tā pati loģika kā sarakstu lapu browserFetch).
    for (let attempt = 1; ; attempt++) {
      try {
        await page.waitForSelector(".announcement-parameters-content, .feature-row", { timeout: 30_000 });
        return await page.content();
      } catch (e) {
        const title = await page.title().catch(() => "");
        if (attempt >= 4 || !/uzgaidiet|just a moment|cloudflare|autoplius/i.test(title)) throw e;
        await sleep([10_000, 30_000, 60_000][attempt - 1] ?? 60_000);
        await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
      }
    }
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function closeApDetailsBrowser() {
  await browser?.close().catch(() => {});
  browser = null;
}

let staleColorsCleared = false;

/** Apstrādā nākamos vēl neatvērtos autoplius sludinājumus, jaunākos vispirms. */
export async function fillAutopliusDetails(limit = AP_DETAILS_PER_TICK, fetchHtml = fetchDetail, delayMs = AP_DETAIL_DELAY_MS) {
  // Līdz 2026-12-18 vīriešu dzimtes krāsas („Sarkans”) kļuva par „Cita”: kamēr lapa nav atvērta no jauna,
  // krāsu nerādām (labāk nekā nepareiza); atverot atkārtoti (AP_TECH_AT), iestatīs pareizo.
  if (!staleColorsCleared) {
    staleColorsCleared = true;
    await db.update(listings).set({ color: null })
      .where(and(eq(listings.source, "autoplius.lt"), eq(listings.color, "Cita"), lt(listings.detailCheckedAt, AP_TECH_AT)))
      .catch((e) => console.error("autoplius krāsu tīrīšana:", e));
  }
  // Bezbilžu sludinājumi rindas sākumā (galerijas nolasīšana tiem dod arī pirmo bildi),
  // tad jaunākie vispirms.
  const todo = await db
    .select({ id: listings.id, url: listings.externalUrl, thumb: listings.externalThumbUrl, trim: listings.trim, make: makes.name, kind: listings.vehicleClass, checkedAt: listings.detailCheckedAt })
    .from(listings)
    .leftJoin(makes, eq(makes.id, listings.makeId))
    // vēl neatvērtie vispirms; tad agrāk atvērtie, kam vēl nav nolasīti publiskie tehniskie dati (AP_TECH_AT, vēlāks par SELLER_FACTS_AT)
    .where(and(eq(listings.source, "autoplius.lt"), eq(listings.status, "active"), or(isNull(listings.detailCheckedAt), lt(listings.detailCheckedAt, AP_TECH_AT))))
    .orderBy(sql`${listings.detailCheckedAt} is null desc`, sql`${listings.externalThumbUrl} is null desc`, desc(listings.createdAt))
    .limit(limit);
  if (!todo.length) return null;
  // tikai atkārtota atvēršana (nav jaunu): maza porcija, lai fona darbs nebremzē vietni (2026-12-09)
  const recheck = todo[0].checkedAt != null;
  if (recheck) todo.splice(DETAIL_RECHECK_BATCH);
  const res = { recheck, checked: 0, features: 0, errors: 0, gone: 0 };
  let consecutiveErrors = 0;
  for (const [i, t] of todo.entries()) {
    if (i) await sleep(delayMs);
    if (!t.url || !t.url.includes("autoplius.lt")) {
      await db.update(listings).set({ detailCheckedAt: new Date() }).where(eq(listings.id, t.id));
      continue;
    }
    try {
      const html = await fetchHtml(t.url);
      res.checked++;
      consecutiveErrors = 0;
      const d = parseApDetails(html);
      if (d.features.length) res.features++;
      const facts = detectSellerFacts("vehicle", d.desc);
      const trim = !t.trim && t.kind === "car" ? detectTrim(t.make, d.desc) : null;
      await db
        .update(listings)
        .set({
          detailCheckedAt: new Date(),
          ...(d.gearbox ? { gearbox: d.gearbox } : {}),
          ...(d.color ? { color: d.color } : {}),
          ...(d.body ? { body: d.body } : {}),
          ...(d.inspectionUntil ? { inspectionUntil: d.inspectionUntil } : {}),
          ...(d.defects ? { defects: d.defects } : {}),
          ...Object.fromEntries(
            (["drive", "seats", "doors", "steering", "euroStandard", "co2", "curbWeightKg", "wheelSize", "firstRegistration", "firstRegCountry", "vin", "fuelCity", "fuelHighway", "fuelCombined"] as const)
              .filter((k) => d[k] != null).map((k) => [k, d[k]]),
          ),
          ...(d.photos.length ? { remotePhotos: d.photos } : {}),
          ...(!t.thumb && d.photos.length ? { externalThumbUrl: d.photos[0] } : {}),
          features: d.features,
          sellerFacts: facts,
          ...(trim ? { trim } : {}),
        })
        .where(eq(listings.id, t.id));
    } catch (e) {
      // Dzēsts sludinājums (404/410): atzīmējam kā pārbaudītu un ejam tālāk —
      // citādi rindas galva ar mirušām lapām mūžīgi bloķē visu nolasīšanu.
      if (e instanceof Error && /^HTTP (404|410)$/.test(e.message)) {
        res.gone++;
        // avots apstiprina, ka sludinājuma vairs nav – noņemam uzreiz (ja atkal parādīsies sarakstā, ievākšana to atjaunos)
        await db.update(listings).set({ detailCheckedAt: new Date(), status: "deleted", updatedAt: new Date() }).where(eq(listings.id, t.id));
        continue;
      }
      res.errors++;
      if (++consecutiveErrors >= 3) break; // iespējama Cloudflare/tilta problēma — pārtraucam kārtu
    }
  }
  return res;
}
