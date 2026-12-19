// Elektroauto WLTP nobraukums sludinājumos (lietotājs 2026-12-18): katrai stundai pārrēķina
// listings.ev_range_min/max no src/content/ev-range.ts (marka, modelis, gads, akumulators, komplektācija, virsbūve).
// Vajadzīgs filtram „Nobraukums ar uzlādi no” (rangemin); sludinājuma lapa skaitļus rēķina pati.
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { evRange } from "@/content/ev-range";

const { listings, makes, models } = schema;

export async function syncEvRanges() {
  const rows = await db
    .select({ id: listings.id, make: makes.name, model: models.name, year: listings.year, batteryKwh: listings.batteryKwh, trim: listings.trim, body: listings.body, title: listings.title, powerKw: listings.powerKw, min: listings.evRangeMin, max: listings.evRangeMax })
    .from(listings)
    .leftJoin(makes, eq(makes.id, listings.makeId))
    .leftJoin(models, eq(models.id, listings.modelId))
    .where(and(eq(listings.kind, "vehicle"), eq(listings.fuel, "Elektro"), sql`${listings.status} in ('active','pending')`));
  let changed = 0;
  for (const r of rows) {
    const e = evRange(r.make, r.model, r);
    const min = e?.min ?? null;
    const max = e?.max ?? null;
    if (min === r.min && max === r.max) continue;
    await db.update(listings).set({ evRangeMin: min, evRangeMax: max }).where(eq(listings.id, r.id));
    changed++;
  }
  return { checked: rows.length, changed };
}

export function startEvRangeSync() {
  const run = () => syncEvRanges().then((r) => r.changed && console.log("EV nobraukums:", r)).catch((e) => console.error("EV nobraukums:", e));
  setTimeout(() => { void run(); setInterval(() => void run(), 60 * 60_000); }, 3 * 60_000);
}
