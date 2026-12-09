import { normalizeSeries } from "@/lib/constants";
// ss.com transporta sarakstos nav pilsētas, ātrumkārbas, krāsas un aprīkojuma, tāpēc katra sludinājuma lapu
// atveram vienu reizi un nolasām TIKAI faktu laukus: Vieta, Ātrumkārba, Krāsa, Virsbūves tips, Vietu skaits,
// Tehniskā apskate un atzīmēto aprīkojumu. Pārdevēja tekstu, kontaktus un bildes neņemam.
// Lietotājs to apstiprināja 2026-11-07. Izslēdz ar SS_DETAILS=off.
import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { BODY_TYPES, COLORS, SS_DETAIL_DELAY_MS, SS_DETAIL_PER_MIN, SS_COORDS_AT, SS_COORDS_MIN_ZOOM, SS_LOOSE_ADDR_AT, SS_PHOTOS_AT, SS_PHOTOS_MAX, SELLER_FACTS_AT, DETAIL_RECHECK_BATCH } from "../constants";
import { detectSellerFacts } from "../seller-facts";
import { detectTrim } from "../trims";
import { attachNearestPlace } from "../geocode";
import { defaultFetch, loadCtx } from "./ss-pages";
import { SS_AREA } from "./ss-rss";

const { listings, makes } = schema;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Galerijas bilžu adreses (800 px, kā ss.com lapā). Bildes neglabājam un nelejupielādējam: pārlūks tās ielādē
 * tieši no ss.com servera ar norādi „Foto: ss.com” (lietotājs 2026-12-04).
 */
export function parseGallery(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/href="(https:\/\/i\.ss\.com\/gallery\/[^"]+?\.800\.jpg)"/g)) out.push(m[1]);
  return [...new Set(out)].slice(0, SS_PHOTOS_MAX);
}

/**
 * Kartes saites koordinātas: „/lv/gmap/….html?mode=1&amp;c=56.6801, 22.5715, 18” (pēdējais – tālummaiņa).
 * Tikai Latvijas robežās un ar pietiekamu tālummaiņu (lietotājs atļāva 2026-12-04).
 */
export function parseMapCoords(html: string): { lat: number; lon: number; zoom: number } | null {
  const m = html.match(/gmap\/[^'"]*?[?&](?:amp;)?c=(-?\d+\.\d+),\s*(-?\d+\.\d+),\s*(\d+)/);
  if (!m) return null;
  const [lat, lon, zoom] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!(lat > 55.6 && lat < 58.1 && lon > 20.9 && lon < 28.3) || zoom < SS_COORDS_MIN_ZOOM) return null;
  return { lat, lon, zoom };
}

/** Nolasa "Vieta:" vērtību no sludinājuma lapas. */
export function parseLocation(html: string): string | null {
  const m = html.match(/class="ads_contacts_name"[^>]*>\s*Vieta:\s*<\/td>\s*<td[^>]*>([^<]{1,80})<\/td>/);
  return m ? m[1].replace(/&nbsp;/g, " ").trim() || null : null;
}

const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

/** Faktu lauki un aprīkojums no transporta sludinājuma lapas. */
/** Pārdevēja apraksta teksts (tikai faktu nolasīšanai ar detectSellerFacts; neglabājam). */
export function ssDescription(html: string): string {
  const m = html.match(/id="msg_div_msg"[^>]*>([\s\S]*?)(?:<table|<div[^>]+id="msg_div_spec"|$)/);
  return m ? decode(m[1].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 6000) : "";
}

export function parseAdDetails(html: string) {
  const opts: Record<string, string> = {};
  for (const m of html.matchAll(/class="ads_opt_name"[^>]*>\s*([^<:]{2,40}):?\s*<\/td>\s*<td[^>]*class="ads_opt"[^>]*>([\s\S]{0,200}?)<\/td>/g)) {
    opts[decode(m[1])] = decode(m[2].replace(/<[^>]+>/g, " "));
  }
  const gearRaw = opts["Ātrumkārba"] ?? "";
  const gearbox = /^autom/i.test(gearRaw) ? "Automāts" : /^manu/i.test(gearRaw) ? "Manuāla" : null;
  const colorRaw = (opts["Krāsa"] ?? "").split(" ")[0];
  const color = colorRaw ? ((COLORS as readonly string[]).find((c) => c.toLowerCase() === colorRaw.toLowerCase()) ?? "Cita") : null;
  const bodyRaw = opts["Virsbūves tips"] ?? "";
  const body = (BODY_TYPES.car as readonly string[]).find((b) => b.toLowerCase() === bodyRaw.toLowerCase()) ?? null;
  const seats = Number(opts["Vietu skaits"]) || null;
  const inspectionUntil = opts["Tehniskā apskate"]?.match(/^\d{2}\.\d{4}$/)?.[0] ?? null;
  // aprīkojums: grupas virsraksts (auto_c_head) un atzīmētie elementi (<b class="auto_c">); neatzīmētie ir parastā tekstā
  const features: string[] = [];
  const spec = html.match(/id="msg_div_spec"[\s\S]*?(?=<\/table><\/div>|$)/)?.[0] ?? "";
  let group = "";
  for (const m of spec.matchAll(/<div class="auto_c_head">([^<]+)<\/div>|<b class="auto_c">([^<]+)<\/b>/g)) {
    if (m[1]) group = decode(m[1]);
    else if (m[2] && group) features.push(`${group}|${decode(m[2])}`);
  }
  return { location: parseLocation(html), gearbox, color, body, seats: seats && seats < 60 ? seats : null, inspectionUntil, features: [...new Set(features)].slice(0, 150) };
}

export function detailsEnabled() {
  return process.env.SS_DETAILS !== "off";
}

/** Ērtību atslēgvārdi → kanoniskais saraksts (kā city24 nolasītājā). */
const AMENITY_KEYS: [string, RegExp][] = [
  ["Balkons", /balkon/i],
  ["Terase", /teras/i],
  ["Lifts", /lifts/i],
  ["Stāvvieta", /stāvvieta|garāža|autonovietne/i],
  ["Mēbelēts", /mēbel/i],
  ["Dzīvnieki atļauti", /dzīvniek/i],
  ["Kamīns", /kamīn/i],
  ["Pirts", /pirts|sauna/i],
  ["Signalizācija", /signaliz/i],
];

/** Īpašuma sludinājuma lauki: Sērija, Mājas tips, Apkure, Stāvoklis, Izbūves gads, Ērtības. */
export function parseAdPropertyDetails(html: string) {
  const opts: Record<string, string> = {};
  for (const m of html.matchAll(/class="ads_opt_name"[^>]*>\s*([^<:]{2,40}):?\s*<\/td>\s*<td[^>]*class="ads_opt"[^>]*>([\s\S]{0,300}?)<\/td>/g)) {
    opts[decode(m[1])] = decode(m[2].replace(/<[^>]+>/g, " "));
  }
  const series = normalizeSeries(opts["Sērija"]);
  const material = (opts["Mājas tips"] ?? "").slice(0, 40) || null;
  const heating = (opts["Apkure"] ?? "").slice(0, 60) || null;
  const condition = (opts["Stāvoklis"] ?? opts["Īpašuma stāvoklis"] ?? "").slice(0, 40) || null;
  const purpose = (opts["Izmantošanas mērķis"] ?? "").slice(0, 60) || null;
  const builtYear = /^\d{4}$/.test(opts["Izbūves gads"] ?? "") ? Number(opts["Izbūves gads"]) : null;
  const floorM = (opts["Stāvs"] ?? "").match(/^(\d{1,2})\/(\d{1,2})$/);
  const ert = opts["Ērtības"] ?? "";
  const amenities = AMENITY_KEYS.filter(([, re]) => re.test(ert)).map(([name]) => name);
  // adrese (lietotājs atļāva 2026-12-04): „Iela: Skolas 19 [Karte]”, „Ciems: Jeņči [Karte]”; tikai ar burtiem
  // (pārdevēji mēdz ierakstīt tikai skaitļus „21 18” – tādu neņemam)
  const clean = (v?: string) => {
    const x = (v ?? "").replace(/\[\s*Karte\s*\]/gi, "").replace(/\s+/g, " ").trim().slice(0, 80);
    return /\p{L}{3,}/u.test(x) ? x : null;
  };
  return {
    street: clean(opts["Iela"]),
    ciems: clean(opts["Ciems"]),
    series,
    material,
    heating,
    condition,
    purpose,
    builtYear,
    floor: floorM ? Number(floorM[1]) : null,
    floors: floorM ? Number(floorM[2]) : null,
    amenities: [...new Set(amenities)],
  };
}

/**
 * Adrese no sludinājuma lapas laukiem: „Ciedri, Saulgoži, Ķekavas pagasts, Ķekavas novads” (iela/mājas nosaukums, ciems, vieta, novads).
 * Ja ciems ir mūsu vietu sarakstā kā šīs vietas ciems – atgriež arī to (sludinājumu pārvieto uz ciemu).
 */
async function addressFor(placeId: number, street: string | null, ciems: string | null) {
  const pl = (await db.execute<{ name: string; region: string; kind: string | null }>(sql`
    select p.name, r.name region, p.kind from places p join regions r on r.id = p.region_id where p.id = ${placeId}`)).rows[0];
  if (!pl) return null;
  const village = ciems && ciems.toLowerCase() !== pl.name.toLowerCase()
    ? (await db.execute<{ id: number; name: string; lat: number; lon: number }>(sql`
        select id, name, lat::float8 lat, lon::float8 lon from places
        where kind = 'village' and parent_id = ${placeId} and lower(name) = lower(${ciems}) and lat is not null limit 1`)).rows[0] ?? null
    : null;
  const parts = [street, ciems && ciems.toLowerCase() !== pl.name.toLowerCase() ? ciems : null, pl.name, pl.region !== pl.name ? pl.region : null]
    .filter((x): x is string => Boolean(x));
  // bez ielas un bez ciema (tikai vieta) – adrese neko nepievieno
  if (parts.length < (pl.region !== pl.name ? 3 : 2)) return null;
  return { address: parts.join(", ").slice(0, 200), village, placeName: pl.name };
}

/** Apstrādā nākamos vēl neatvērtos ss.com īpašuma sludinājumus, jaunākos vispirms. */
export async function fillPropertyDetails(limit = SS_DETAIL_PER_MIN, fetchHtml = defaultFetch, delayMs = SS_DETAIL_DELAY_MS) {
  const todo = await db
    .select({ id: listings.id, url: listings.externalUrl, address: listings.address, placeId: listings.placeId, title: listings.title, geoPrecision: listings.geoPrecision, checkedAt: listings.detailCheckedAt })
    .from(listings)
    .where(and(eq(listings.source, "ss.com"), eq(listings.kind, "property"), eq(listings.status, "active"),
      // vēl neatvērtie un tie, kam nav adreses un kas atvērti pirms adreses nolasīšanas
      or(isNull(listings.detailCheckedAt), lt(listings.detailCheckedAt, SS_COORDS_AT), lt(listings.detailCheckedAt, SELLER_FACTS_AT),
        // ss.com „Cits” bez vietas un adreses – vēlreiz pēc ielas nolasīšanas ieviešanas
        and(isNull(listings.placeId), isNull(listings.address), lt(listings.detailCheckedAt, SS_LOOSE_ADDR_AT)))))
    // jaunie (vēl neatvērtie) vispirms; atkārtotā atvēršana (fakti u.c.) – mazās porcijās (sk. recheckOnly)
    .orderBy(sql`${listings.detailCheckedAt} is null desc`, desc(listings.createdAt))
    .limit(limit);
  if (!todo.length) return null;
  // tikai atkārtota atvēršana (nav jaunu): maza porcija, lai fona darbs nebremzē vietni (2026-12-09)
  const recheck = todo[0].checkedAt != null;
  if (recheck) todo.splice(DETAIL_RECHECK_BATCH);
  const res = { recheck, checked: 0, filled: 0, addresses: 0, villages: 0, coords: 0, errors: 0 };
  for (const [i, t] of todo.entries()) {
    if (i) await sleep(delayMs);
    if (!t.url?.startsWith("https://www.ss.com/msg/")) {
      await db.update(listings).set({ detailCheckedAt: new Date() }).where(eq(listings.id, t.id));
      continue;
    }
    try {
      const html = await fetchHtml(t.url);
      res.checked++;
      const d = parseAdPropertyDetails(html);
      const photos = parseGallery(html);
      const facts = detectSellerFacts("property", ssDescription(html));
      // precīzas koordinātas no ss.com kartes saites – Google ģeokodēšana vairs nav vajadzīga (esošu ielas precizitāti neaiztiekam)
      const coords = t.geoPrecision !== "street" ? parseMapCoords(html) : null;
      if (coords) res.coords++;
      if (d.series || d.material || d.heating || d.builtYear || d.amenities.length) res.filled++;
      const addr = !t.address && (d.street || d.ciems) && t.placeId ? await addressFor(t.placeId, d.street, d.ciems) : null;
      // ss.com „Cits” (…/dobele-and-reg/other/…): vietas nav, bet ir iela – adrese ar novadu; ģeokodēšana atradīs
      // koordinātas un tuvāko vietu (geocode.ts attachNearestPlace)
      const area = !t.placeId && !t.address && d.street ? SS_AREA[t.url.split("/").find((seg) => seg in SS_AREA) ?? ""] : undefined;
      const looseAddr = area ? [d.street, d.ciems, area.city ?? (area.regions.length === 1 ? area.regions[0] : null)].filter(Boolean).join(", ") : null;
      if (looseAddr) res.addresses++;
      if (addr) res.addresses++;
      if (addr?.village) res.villages++;
      await db
        .update(listings)
        .set({
          detailCheckedAt: new Date(),
          ...(d.series ? { series: d.series } : {}),
          ...(d.material ? { material: d.material } : {}),
          ...(d.heating ? { heating: d.heating } : {}),
          ...(d.condition ? { condition: d.condition } : {}),
          ...(d.purpose ? { purpose: d.purpose } : {}),
          ...(d.builtYear ? { builtYear: d.builtYear } : {}),
          ...(d.floor ? { floor: d.floor } : {}),
          ...(d.floors ? { floors: d.floors } : {}),
          amenities: d.amenities,
          sellerFacts: facts,
          ...(photos.length ? { remotePhotos: photos } : {}),
          ...(addr ? { address: addr.address } : looseAddr ? { address: looseAddr } : {}),
          // ciems ir šī pagasta ciems mūsu vietu sarakstā → precīzāka vieta (un virsraksta beigas)
          ...(addr?.village ? {
            placeId: addr.village.id, lat: addr.village.lat, lon: addr.village.lon, geoPrecision: "place",
            ...(t.title.endsWith(`, ${addr.placeName}`) ? { title: `${t.title.slice(0, -addr.placeName.length)}${addr.village.name}` } : {}),
          } : {}),
          ...(coords ? { lat: coords.lat, lon: coords.lon, geoPrecision: "street" } : {}),
        })
        .where(eq(listings.id, t.id));
      // bez vietas (ss.com „Cits”) – tuvākā vieta pēc koordinātām
      if (coords && !t.placeId && !addr?.village) await attachNearestPlace(t.id, coords.lat, coords.lon);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/\b404\b/.test(msg)) {
        await db.update(listings).set({ detailCheckedAt: new Date(), status: "deleted", updatedAt: new Date() }).where(eq(listings.id, t.id)); // 404 – avotā dzēsts
      } else {
        res.errors++;
        if ((e as { retryAfter?: number }).retryAfter) break;
      }
    }
  }
  return res;
}

/** Apstrādā nākamos vēl neatvērtos (vai pirms aprīkojuma nolasīšanas atvērtos) sludinājumus, jaunākos vispirms. */
export async function fillVehicleCities(limit = SS_DETAIL_PER_MIN, fetchHtml = defaultFetch, delayMs = SS_DETAIL_DELAY_MS) {
  const todo = await db
    .select({ id: listings.id, url: listings.externalUrl, placeId: listings.placeId, body: listings.body, trim: listings.trim, make: makes.name, checkedAt: listings.detailCheckedAt })
    .from(listings)
    .leftJoin(makes, eq(makes.id, listings.makeId))
    .where(and(eq(listings.source, "ss.com"), eq(listings.kind, "vehicle"), eq(listings.status, "active"), or(isNull(listings.detailCheckedAt), lt(listings.detailCheckedAt, SS_PHOTOS_AT), lt(listings.detailCheckedAt, SELLER_FACTS_AT))))
    // jaunie (vēl neatvērtie) vispirms; atkārtotā atvēršana (fakti u.c.) – mazās porcijās (sk. recheckOnly)
    .orderBy(sql`${listings.detailCheckedAt} is null desc`, desc(listings.createdAt))
    .limit(limit);
  if (!todo.length) return null;
  // tikai atkārtota atvēršana (nav jaunu): maza porcija, lai fona darbs nebremzē vietni (2026-12-09)
  const recheck = todo[0].checkedAt != null;
  if (recheck) todo.splice(DETAIL_RECHECK_BATCH);
  const ctx = await loadCtx();
  const res = { recheck, checked: 0, found: 0, features: 0, gone: 0, errors: 0 };
  for (const [i, t] of todo.entries()) {
    if (i) await sleep(delayMs);
    if (!t.url?.startsWith("https://www.ss.com/msg/")) {
      await db.update(listings).set({ detailCheckedAt: new Date() }).where(eq(listings.id, t.id));
      continue;
    }
    try {
      const html = await fetchHtml(t.url);
      res.checked++;
      const d = parseAdDetails(html);
      const photos = parseGallery(html);
      const desc = ssDescription(html);
      const facts = detectSellerFacts("vehicle", desc);
      const trim = !t.trim ? detectTrim(t.make, desc) : null;
      const city = !t.placeId && d.location ? ctx.findCity(d.location) : null;
      if (city) res.found++;
      if (d.features.length) res.features++;
      await db
        .update(listings)
        .set({
          detailCheckedAt: new Date(),
          ...(city ? { placeId: city.id, lat: city.lat + (Math.random() - 0.5) * 0.01, lon: city.lon + (Math.random() - 0.5) * 0.02, geoPrecision: "place" } : {}),
          ...(d.gearbox ? { gearbox: d.gearbox } : {}),
          ...(d.color ? { color: d.color } : {}),
          ...(d.body ? { body: d.body } : {}), // ss.com norādītais virsbūves tips precīzāks par minējumu pēc modeļa
          ...(d.seats ? { seats: d.seats } : {}),
          ...(d.inspectionUntil ? { inspectionUntil: d.inspectionUntil } : {}),
          features: d.features,
          ...(photos.length ? { remotePhotos: photos } : {}),
          sellerFacts: facts,
          ...(trim ? { trim } : {}),
        })
        .where(eq(listings.id, t.id));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // 404 = sludinājums dzēsts; atzīmējam kā pārbaudītu, lai neatgrieztos
      if (/\b404\b/.test(msg)) {
        res.gone++;
        await db.update(listings).set({ detailCheckedAt: new Date(), status: "deleted", updatedAt: new Date() }).where(eq(listings.id, t.id)); // 404 – avotā dzēsts
      } else {
        res.errors++;
        if ((e as { retryAfter?: number }).retryAfter) break; // portāls lūdz pagaidīt
      }
    }
  }
  return res;
}
