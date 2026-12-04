// Adrešu ģeokodēšana (Google Geocoding API) īpašumu precīzai vietai kartē.
// Atslēga: GOOGLE_GEOCODING_KEY (servera atslēga, ierobežota tikai uz Geocoding API).
// Katra adrese tiek vaicāta vienreiz (geocode_cache); par rezultātu pieņem tikai ielas/mājas precizitāti Latvijā.
import { and, eq, isNotNull, or, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";

const { listings, geocodeCache } = schema;
const KEY = () => process.env.GOOGLE_GEOCODING_KEY ?? "";
export const geocodingEnabled = () => Boolean(KEY());

type Hit = { lat: number; lon: number } | null;

async function lookup(address: string): Promise<Hit> {
  const q = new URLSearchParams({ address, components: "country:LV", region: "lv", language: "lv", key: KEY() });
  const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${q}`, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Geocoding HTTP ${r.status}`);
  const j = (await r.json()) as {
    status: string;
    error_message?: string;
    results?: { types: string[]; geometry: { location: { lat: number; lng: number }; location_type: string } }[];
  };
  if (j.status === "ZERO_RESULTS") return null;
  if (j.status !== "OK") throw new Error(`Geocoding ${j.status}${j.error_message ? `: ${j.error_message}` : ""}`);
  const hit = j.results?.find(
    (x) => ["ROOFTOP", "RANGE_INTERPOLATED"].includes(x.geometry.location_type) || x.types.some((t) => ["street_address", "premise", "subpremise", "route"].includes(t)),
  );
  if (!hit) return null;
  const { lat, lng } = hit.geometry.location;
  return lat > 55.6 && lat < 58.2 && lng > 20.8 && lng < 28.4 ? { lat, lon: lng } : null; // tikai Latvija
}

/**
 * Sludinājumam bez vietas (ss.com „Cits”) pēc ģeokodētām koordinātām piesaista tuvāko vietu (ciems, pilsēta, pagasts,
 * apkaime) līdz ~15 km un pieliek tās nosaukumu virsraksta beigās.
 */
export async function attachNearestPlace(listingId: string, lat: number, lon: number) {
  const p = (await db.execute<{ id: number; name: string }>(sql`
    select id, name from places
    where lat is not null and coalesce(kind, '') <> 'city' and abs(lat - ${lat}::float8) < 0.15 and abs(lon - ${lon}::float8) < 0.25
    order by (lat - ${lat}::float8) ^ 2 + ((lon - ${lon}::float8) * 0.55) ^ 2 limit 1`)).rows[0];
  if (!p) return;
  await db.execute(sql`update listings set place_id = ${p.id}, title = left(title || ', ' || ${p.name}::text, 120)
    where id = ${listingId} and place_id is null`);
}

/** Ģeokodē līdz `limit` aktīviem sludinājumiem ar adresi, kam vēl nav ielas precizitātes. */
export async function geocodePending(limit = 40) {
  if (!geocodingEnabled()) return { done: 0, found: 0, cached: 0, errors: 0, skipped: "nav GOOGLE_GEOCODING_KEY" };
  const rows = await db
    .select({ id: listings.id, address: listings.address, placeId: listings.placeId })
    .from(listings)
    .where(and(eq(listings.status, "active"), isNotNull(listings.address), or(isNull(listings.geoPrecision), ne(listings.geoPrecision, "street")), sql`not exists (select 1 from geocode_cache c where c.query = ${listings.address} and c.ok = false)`))
    .limit(limit);
  const res = { done: 0, found: 0, cached: 0, errors: 0 };
  for (const r of rows) {
    const query = r.address!;
    let hit: Hit;
    const cached = await db.query.geocodeCache.findFirst({ where: eq(geocodeCache.query, query) });
    if (cached) {
      hit = cached.ok ? { lat: cached.lat!, lon: cached.lon! } : null;
      res.cached++;
    } else {
      try {
        hit = await lookup(query);
      } catch (err) {
        res.errors++;
        console.error("Ģeokodēšana neizdevās:", err instanceof Error ? err.message : err);
        if (res.errors >= 3) break; // piem. nederīga atslēga vai kvota
        continue;
      }
      await db.insert(geocodeCache).values({ query, lat: hit?.lat ?? null, lon: hit?.lon ?? null, ok: Boolean(hit) }).onConflictDoNothing();
    }
    res.done++;
    if (hit) {
      res.found++;
      await db.update(listings).set({ lat: hit.lat, lon: hit.lon, geoPrecision: "street" }).where(eq(listings.id, r.id));
      if (!r.placeId) await attachNearestPlace(r.id, hit.lat, hit.lon);
    }
  }
  return res;
}

/** Ielas veidi: ja pirmajā daļā tāda nav, otrajā mēģinājumā pieliekam „iela” („Skolas 19” → „Skolas iela 19”). */
const STREET_TYPE = /(iela|gatve|prospekts|bulvāris|šoseja|laukums|dambis|ceļš|aleja|krastmala|līnija|šķērsiela|sēta)\b/i;

/** Otrā mēģinājuma pieraksts neatrastai adresei vai null, ja tāda nav (bez mājas numura – „Sidrabi” – nav ko precizēt). */
export function geocodeVariant(address: string): string | null {
  const [first, ...rest] = address.split(",").map((s) => s.trim());
  const m = first.match(/^(\D*?\p{L}{3,}\D*?)\s+(\d+\s?[\p{L}]?(?:[-/]\d+)?(?:\s?k-?\d+)?)$/u);
  if (!m || STREET_TYPE.test(m[1])) return null;
  // dzīvokļa numuru („5-12” → „5”) Google bieži nesaprot
  return [`${m[1]} iela ${m[2].replace(/(\d[\p{L}]?)[-/]\d+$/u, "$1")}`, ...rest].join(", ");
}

/**
 * Otrais mēģinājums adresēm, kuras Google pirmoreiz neatrada ielas precizitātē (2026-12-03: 5056 sludinājumi, piem. „Skolas 19, Brocēni”).
 * Variantu glabā geocode_cache kā atsevišķu vaicājumu, tāpēc katru jautā tikai vienreiz.
 */
export async function geocodeRetryFailed(limit = 20) {
  if (!geocodingEnabled()) return null;
  const rows = (await db.execute<{ id: string; address: string }>(sql`
    select l.id, l.address from listings l
    join geocode_cache c on c.query = l.address and c.ok = false
    where l.status = 'active' and l.address is not null and coalesce(l.geo_precision, '') <> 'street'
    order by l.created_at desc limit 400`)).rows;
  const res = { tried: 0, found: 0, errors: 0 };
  for (const r of rows) {
    if (res.tried >= limit) break;
    const variant = geocodeVariant(r.address);
    if (!variant) continue;
    const cached = await db.query.geocodeCache.findFirst({ where: eq(geocodeCache.query, variant) });
    let hit: Hit;
    if (cached) {
      if (!cached.ok) continue;
      hit = { lat: cached.lat!, lon: cached.lon! };
    } else {
      res.tried++;
      try {
        hit = await lookup(variant);
      } catch (err) {
        res.errors++;
        console.error("Ģeokodēšana (2. mēģinājums) neizdevās:", err instanceof Error ? err.message : err);
        if (res.errors >= 3) break;
        continue;
      }
      await db.insert(geocodeCache).values({ query: variant, lat: hit?.lat ?? null, lon: hit?.lon ?? null, ok: Boolean(hit) }).onConflictDoNothing();
    }
    if (hit) {
      res.found++;
      // visi aktīvie sludinājumi ar to pašu adresi
      await db.update(listings).set({ lat: hit.lat, lon: hit.lon, geoPrecision: "street" })
        .where(and(eq(listings.address, r.address), eq(listings.status, "active")));
    }
  }
  return res;
}
