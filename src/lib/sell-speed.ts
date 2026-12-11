// „Cik ātri pārdodas” (lietotājs 2026-12-11): cik ilgi līdzīgi auto ir tirgū, līdz sludinājums tiek noņemts,
// un cik bieži pārdevēji samazina cenu. Tikai ss.com: tur pilnā kārta noņemtos atzīmē uzreiz (reizi dienā), citiem
// portāliem noņemšanu redzam tikai pēc EXTERNAL_TTL_DAYS, tāpēc ilgums būtu sagrozīts.
// Vēl esošie sludinājumi ir „cenzēti” novērojumi → mediāna pēc Kaplana–Meiera (citādi rezultāts būtu par īsu).
// Noņemts sludinājums ≠ pārdots (var būt arī pārdomāts / ievietots no jauna), tāpēc tekstā rakstām „noņemts”.
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { groupPrimaryOnly } from "./dedupe";
import { cached } from "./search";
import { SELL_SPEED } from "./constants";

const { listings } = schema;

export type SellSpeed = { medianDays: number; n: number; removed: number; cutPct: number };

/** Kaplana–Meiera mediāna (dienas) no ilgumiem ar notikumu (noņemts) vai cenzētiem (vēl tirgū). */
export function kmMedian(rows: { days: number; removed: boolean }[]): number | null {
  const sorted = [...rows].sort((a, b) => a.days - b.days);
  let atRisk = sorted.length;
  let surv = 1;
  let i = 0;
  while (i < sorted.length) {
    const d = sorted[i].days;
    let ev = 0, all = 0;
    while (i < sorted.length && sorted[i].days === d) { if (sorted[i].removed) ev++; all++; i++; }
    if (ev && atRisk) surv *= 1 - ev / atRisk;
    atRisk -= all;
    if (surv <= 0.5) return d;
  }
  return null; // vairāk nekā puse vēl tirgū – mediāna vēl nav zināma
}

export function sellSpeed(makeId: number, modelId?: number | null): Promise<SellSpeed | null> {
  return cached(`speed1:${makeId}:${modelId ?? ""}`, async () => {
    const rows = await db
      .select({
        days: sql<number>`floor(extract(epoch from (case when ${listings.status} = 'deleted' then ${listings.updatedAt} else now() end) - ${listings.createdAt}) / 86400)::int`,
        removed: sql<boolean>`${listings.status} = 'deleted'`,
        cut: sql<boolean>`${listings.firstPrice} is not null and ${listings.firstPrice} > ${listings.price}`,
      })
      .from(listings)
      .where(and(
        eq(listings.source, "ss.com"), eq(listings.kind, "vehicle"), eq(listings.makeId, makeId),
        modelId ? eq(listings.modelId, modelId) : sql`true`,
        gt(listings.createdAt, SELL_SPEED.FROM),
        sql`${listings.status} in ('active', 'deleted')`, groupPrimaryOnly,
      ));
    // noņemti jau 0.–1. dienā – parasti atkārtoti ievietoti vai pārvietoti sludinājumi, nevis tirgus ilgums
    const sample = rows.filter((r) => !(r.removed && Number(r.days) <= 1));
    const removed = sample.filter((r) => r.removed).length;
    if (sample.length < SELL_SPEED.MIN_N || removed < SELL_SPEED.MIN_REMOVED) return null;
    const med = kmMedian(sample.map((r) => ({ days: Math.max(0, Number(r.days)), removed: Boolean(r.removed) })));
    if (med == null) return null;
    return { medianDays: Math.max(1, med), n: sample.length, removed, cutPct: Math.round((sample.filter((r) => r.cut).length / sample.length) * 100) };
  });
}
