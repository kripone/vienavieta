// Apkaimes dzīvokļu cenu statistika SEO lapām: piedāvājuma cenas no aktīvajiem sludinājumiem
// konkrētajā apkaimē + reālie VZD darījumi pēdējos 12 mēnešos apkaimes centra apkārtnē.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { groupPrimaryOnly } from "./dedupe";

export type AreaStats = {
  asking: { n: number; sqm: number | null; median: number | null };
  byRooms: { rooms: number; n: number; sqm: number; median: number }[];
  vzd: { n: number; sqm: number; median: number } | null;
};

export async function areaPriceStats(placeId: number): Promise<AreaStats | null> {
  const place = await db.execute<{ lat: number; lon: number }>(sql`select lat, lon from places where id = ${placeId}`);
  if (!place.rows.length) return null;
  const { lat, lon } = place.rows[0];
  const [asking, byRooms, vzd] = await Promise.all([
    db.execute<{ n: string; sqm: number | null; median: number | null }>(sql`
      select count(*) n,
        percentile_cont(0.5) within group (order by price::float / area_m2) sqm,
        percentile_cont(0.5) within group (order by price) median
      from listings
      where place_id = ${placeId} and status = 'active' and kind = 'property'
        and property_type = 'Dzīvoklis' and deal = 'sell' and price > 0 and area_m2 > 10 and price::float / area_m2 between 50 and 20000 and ${groupPrimaryOnly}`),
    db.execute<{ rooms: number; n: string; sqm: number; median: number }>(sql`
      select least(rooms, 4) rooms, count(*) n,
        percentile_cont(0.5) within group (order by price::float / area_m2) sqm,
        percentile_cont(0.5) within group (order by price) median
      from listings
      where place_id = ${placeId} and status = 'active' and kind = 'property'
        and property_type = 'Dzīvoklis' and deal = 'sell' and price > 0 and area_m2 > 10 and rooms between 1 and 10 and price::float / area_m2 between 50 and 20000 and ${groupPrimaryOnly}
      group by least(rooms, 4) having count(*) >= 3 order by 1`),
    // VZD darījumiem apkaime nav norādīta: ņemam ~1,2 km apkārtni ap apkaimes centru un to godīgi norādām lapā
    db.execute<{ n: string; sqm: number | null; median: number | null }>(sql`
      select count(*) n,
        percentile_cont(0.5) within group (order by amount::float / area_m2) sqm,
        percentile_cont(0.5) within group (order by amount) median
      from vzd_deals
      where day >= current_date - interval '12 months' and amount >= 2000 and area_m2 > 10
        and amount::float / area_m2 >= 100
        and lat between ${lat - 0.011} and ${lat + 0.011}
        and lon between ${lon - 0.018} and ${lon + 0.018}`),
  ]);
  const a = asking.rows[0];
  const v = vzd.rows[0];
  return {
    asking: { n: Number(a?.n ?? 0), sqm: a?.sqm != null ? Math.round(Number(a.sqm)) : null, median: a?.median != null ? Math.round(Number(a.median)) : null },
    byRooms: byRooms.rows.map((r) => ({ rooms: Number(r.rooms), n: Number(r.n), sqm: Math.round(Number(r.sqm)), median: Math.round(Number(r.median)) })),
    vzd: v && Number(v.n) >= 10 && v.sqm != null ? { n: Number(v.n), sqm: Math.round(Number(v.sqm)), median: Math.round(Number(v.median)) } : null,
  };
}
