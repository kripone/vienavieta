// Īpašuma atskaite (lietotājs 2026-12-18): vienā lapā vēsture un tirgus dati par konkrēto sludinājumu.
// Tikai mūsu dati un VZD atvērtie dati – citu vietņu (kadastrakarte.lv, tirgusdati.lv) datus neņemam.
// Lapa: src/app/sludinajumi/[id]/atskaite/page.tsx.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { groupPrimaryAs } from "./dedupe";

const primary = groupPrimaryAs("l");

type L = {
  id: string; kind: string; propertyType: string | null; deal: string | null; placeId: number | null;
  rooms: number | null; areaM2: string | null; floor: number | null; address: string | null;
  price: number; createdAt: Date; groupKey: string | null; lat: number | null; lon: number | null; geoPrecision: string | null;
};

export type EarlierListing = { id: string; source: string; externalUrl: string | null; firstSeen: Date; lastSeen: Date; firstPrice: number; lastPrice: number; status: string };

/** Tas pats objekts agrāk vai citā portālā: tā pati vieta, tips, darījums, istabas, platība ±1,5 %, stāvs/adrese, ja zināmi. */
export async function sameObjectListings(l: L): Promise<EarlierListing[]> {
  const area = l.areaM2 ? Number(l.areaM2) : null;
  if (!l.placeId || !l.propertyType || !l.deal || !area) return [];
  const r = await db.execute<{ id: string; source: string; created_at: string; updated_at: string; first_price: number | null; price: number; status: string; external_url: string | null }>(sql`
    select l.id, l.source, l.external_url, l.created_at, l.updated_at, l.first_price, l.price, l.status
    from listings l
    where l.id <> ${l.id} and l.kind = 'property' and l.place_id = ${l.placeId} and l.property_type = ${l.propertyType} and l.deal = ${l.deal}
      and l.area_m2 between ${area * 0.985} and ${area * 1.015}
      and ${l.rooms != null ? sql`l.rooms = ${l.rooms}` : sql`true`}
      and ${l.floor != null ? sql`(l.floor is null or l.floor = ${l.floor})` : sql`true`}
      and ${l.address ? sql`(l.address is null or lower(l.address) = lower(${l.address}))` : sql`true`}
      and l.status <> 'hidden'
    order by l.created_at asc limit 12`);
  return r.rows.map((x) => ({
    id: x.id, source: x.source, externalUrl: x.external_url, firstSeen: new Date(x.created_at), lastSeen: new Date(x.updated_at),
    firstPrice: x.first_price ?? x.price, lastPrice: x.price, status: x.status,
  }));
}

export type AreaMarket = {
  n: number; median: number; p10: number; p90: number; rank: number | null;
  roomsN: number; roomsMedian: number | null; perM2: boolean;
};

/** Piedāvājums tajā pašā vietā (apkaimē/pilsētā/pagastā): tas pats tips un darījums, dublikāti vienreiz. */
export async function areaMarket(l: L): Promise<AreaMarket | null> {
  if (!l.placeId || !l.propertyType || !l.deal) return null;
  const area = l.areaM2 ? Number(l.areaM2) : null;
  const perM2 = Boolean(area && area >= 10);
  const v = perM2 ? sql`l.price / l.area_m2` : sql`l.price::float`;
  const r = await db.execute<{ n: string; median: number; p10: number; p90: number; below: string; rn: string; rmedian: number | null }>(sql`
    select count(*) n,
      percentile_cont(0.5) within group (order by ${v}) median,
      percentile_cont(0.1) within group (order by ${v}) p10,
      percentile_cont(0.9) within group (order by ${v}) p90,
      count(*) filter (where ${v} < ${perM2 ? l.price / area! : l.price}) below,
      count(*) filter (where ${l.rooms != null ? sql`l.rooms = ${l.rooms}` : sql`false`}) rn,
      percentile_cont(0.5) within group (order by ${v}) filter (where ${l.rooms != null ? sql`l.rooms = ${l.rooms}` : sql`false`}) rmedian
    from listings l
    where l.status = 'active' and l.kind = 'property' and l.place_id = ${l.placeId} and l.property_type = ${l.propertyType}
      and l.deal = ${l.deal} and l.price > 0 and ${perM2 ? sql`l.area_m2 >= 10` : sql`true`} and ${primary}`);
  const x = r.rows[0];
  const n = Number(x?.n ?? 0);
  if (n < 5) return null;
  const rn = Number(x.rn);
  return {
    n, median: Number(x.median), p10: Number(x.p10), p90: Number(x.p90),
    rank: Math.round((Number(x.below) / n) * 100),
    roomsN: rn, roomsMedian: rn >= 5 && x.rmedian != null ? Number(x.rmedian) : null, perM2,
  };
}

/** Bruto īres atdeve: vidējā īres maksa €/m² mēnesī tajā pašā vietā × 12 / šī dzīvokļa €/m². */
export async function rentYield(l: L): Promise<{ rentPerM2: number; n: number; yieldPct: number } | null> {
  const area = l.areaM2 ? Number(l.areaM2) : null;
  if (l.deal !== "sell" || l.propertyType !== "Dzīvoklis" || !l.placeId || !area || area < 15) return null;
  const r = await db.execute<{ n: string; median: number | null }>(sql`
    select count(*) n, percentile_cont(0.5) within group (order by l.price / l.area_m2) median
    from listings l
    where l.status = 'active' and l.property_type = 'Dzīvoklis' and l.deal = 'rent' and l.place_id = ${l.placeId}
      and l.area_m2 >= 15 and l.price / l.area_m2 between 1 and 100 and ${primary}`);
  const n = Number(r.rows[0]?.n ?? 0);
  const m = r.rows[0]?.median;
  if (n < 5 || m == null) return null;
  const rent = Number(m);
  return { rentPerM2: Math.round(rent * 10) / 10, n, yieldPct: Math.round(((rent * 12) / (l.price / area)) * 1000) / 10 };
}

/** VZD darījumi apkārtnē (~400 m) pa gadiem: €/m² mediāna un skaits (tikai ar precīzām koordinātām). */
export async function vzdTrend(l: L): Promise<{ year: number; n: number; median: number }[]> {
  if (l.propertyType !== "Dzīvoklis" || l.geoPrecision !== "street" || l.lat == null || l.lon == null) return [];
  const r = await db.execute<{ y: number; n: string; median: number }>(sql`
    select extract(year from day)::int y, count(*) n, percentile_cont(0.5) within group (order by amount / area_m2::float) median
    from vzd_deals
    where lat between ${l.lat - 0.0036} and ${l.lat + 0.0036} and lon between ${l.lon - 0.0065} and ${l.lon + 0.0065}
      and amount >= 2000 and area_m2 > 0 and amount / area_m2::float >= 100
      and day >= (date_trunc('year', current_date) - interval '5 years') -- tikai pilni gadi + tekošais
    group by 1 having count(*) >= 3 order by 1`);
  return r.rows.map((x) => ({ year: Number(x.y), n: Number(x.n), median: Math.round(Number(x.median)) }));
}
