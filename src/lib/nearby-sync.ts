// Meklēšanas filtriem „Tuvumā” un „Energoklase” (2026-12-19, lietotājs: „lai meklētājs ņem vērā atskaitē rakstīto”):
// katram aktīvam īpašumam ar ielas precizitātes koordinātām saglabā attālumu līdz tuvākajai pieturai, skolai,
// bērnudārzam, veikalam un parkam (listings.dist_*) un ēkas energoklasi (BIS). Tie paši dati kā atskaitē
// (src/lib/nearby.ts), tikai iepriekš aprēķināti, lai meklēšana nerēķina attālumus katram sludinājumam.
// Darbojas ievākšanas workerī (mājas Mac), porcijās; atkārto pēc NEARBY_SYNC.refreshDays.
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { NEARBY_SYNC } from "./constants";
import { energyCertFor } from "./nearby";

const R = 1500; // m – tālāk par to attālumu neglabājam (null)
const DEG = R / 111_320;

/** min attālums (m) līdz tabulas punktiem `t` ap b.lat/b.lon, ja ≤ R; citādi null */
const nearest = (from: SQL, where: SQL = sql`true`) => sql`(
  select min(d)::int from (
    select 111320 * sqrt(power(x.lat - b.lat, 2) + power((x.lon - b.lon) * b.c, 2)) d
    from ${from} x
    where ${where} and x.lat between b.lat - ${DEG}::float8 and b.lat + ${DEG}::float8
      and x.lon between b.lon - ${DEG}::float8 / b.c and b.lon + ${DEG}::float8 / b.c
  ) q where d <= ${R})`;
const poi = (kind: string) => nearest(sql`pois`, sql`x.kind = ${kind}`);

export async function syncNearbyBatch(): Promise<{ done: number; eclass: number }> {
  const loaded = await db.execute<{ n: string }>(sql`select (select count(*) from pois) + 0 n`);
  if (Number(loaded.rows[0]?.n ?? 0) === 0) return { done: 0, eclass: 0 }; // OSM vēl nav ielādēts
  const rows = await db.execute<{ id: string }>(sql`
    with b as (
      select id, lat, lon, cos(radians(lat)) c from listings
      where status = 'active' and kind = 'property' and geo_precision = 'street' and lat is not null and lon is not null
        and (nearby_at is null or nearby_at < now() - make_interval(days => ${NEARBY_SYNC.refreshDays}))
      order by nearby_at nulls first
      limit ${NEARBY_SYNC.batch}
    )
    update listings l set
      dist_stop = ${nearest(sql`transit_stops`)},
      dist_school = ${poi("school")},
      dist_kindergarten = ${poi("kindergarten")},
      dist_shop = ${poi("shop")},
      dist_park = ${poi("park")},
      nearby_at = now()
    from b where l.id = b.id
    returning l.id`);
  const ids = rows.rows.map((r) => r.id);
  // energoklase: tā pati sasaiste kā atskaitē (adrese + pilsēta/novads)
  let eclass = 0;
  if (ids.length) {
    const homes = await db.execute<{ id: string; address: string | null; place: string | null; region: string | null }>(sql`
      select l.id, l.address, p.name place, r.name region from listings l
      left join places p on p.id = l.place_id left join regions r on r.id = p.region_id
      where l.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) and l.address is not null
        and l.property_type in ('Dzīvoklis', 'Māja', 'Istaba')`);
    for (const h of homes.rows) {
      const cert = await energyCertFor({ address: h.address }, [h.place, h.region]).catch(() => null);
      const cls = cert?.energyClass?.trim().toUpperCase() || null;
      await db.execute(sql`update listings set energy_class = ${cls} where id = ${h.id}`);
      if (cls) eclass++;
    }
  }
  return { done: ids.length, eclass };
}

let started = false;
export function startNearbySync() {
  if (started || process.env.NEARBY_SYNC === "off") return;
  started = true;
  (async () => {
    await new Promise((r) => setTimeout(r, 5 * 60_000));
    for (;;) {
      const r = await syncNearbyBatch().catch((e) => (console.error("[tuvumā] kļūda:", e instanceof Error ? e.message : e), null));
      if (r?.done) console.log("[tuvumā]", JSON.stringify(r));
      await new Promise((res) => setTimeout(res, r?.done ? NEARBY_SYNC.pauseMs : NEARBY_SYNC.idleMs));
    }
  })();
}
