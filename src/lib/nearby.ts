// Atskaites vaicājumi atvērtajiem datiem: objekti tuvumā (OSM), pieturas (GTFS), ēkas energosertifikāts (BIS).
import { and, desc, eq, sql, type AnyColumn } from "drizzle-orm";
import { db, schema } from "@/db";
import { NEARBY, POI_KINDS } from "./constants";
import { slug } from "./importers/ss-rss";
import { houseKey } from "./vzd-key";

const M_PER_DEG = 111_320;

/** bbox ± r metri un attāluma izteiksme (vienkāršota plakne – pietiek 2 km robežās) */
function geo(t: { lat: AnyColumn; lon: AnyColumn }, lat: number, lon: number, r: number) {
  const cos = Math.cos((lat * Math.PI) / 180);
  const dLat = r / M_PER_DEG, dLon = r / (M_PER_DEG * cos);
  return {
    box: sql`${t.lat} between ${lat - dLat} and ${lat + dLat} and ${t.lon} between ${lon - dLon} and ${lon + dLon}`,
    dist: sql<number>`(${M_PER_DEG}::float8 * sqrt(power(${t.lat} - ${lat}::float8, 2) + power((${t.lon} - ${lon}::float8) * ${cos}::float8, 2)))`,
  };
}

/** Iešanas laiks minūtēs pa ielām (aplēse no attāluma taisnā līnijā) */
export const walkMin = (m: number) => Math.max(1, Math.round((m * NEARBY.DETOUR) / NEARBY.WALK_M_MIN));

export type Poi = { kind: string; name: string | null; dist: number };

/** Tuvākie objekti katrā kategorijā (līdz NEARBY.PER_KIND, rādiusā NEARBY.RADIUS_M) */
export async function nearbyPois(lat: number, lon: number) {
  const { box, dist } = geo(schema.pois, lat, lon, NEARBY.RADIUS_M);
  const rows = await db.execute<{ kind: string; name: string | null; dist: number }>(sql`
    select kind, name, dist from (
      select ${schema.pois.kind} as kind, ${schema.pois.name} as name, ${dist} as dist,
        row_number() over (partition by ${schema.pois.kind} order by ${dist}) as rn
      from ${schema.pois} where ${box}
    ) x where rn <= ${NEARBY.PER_KIND} and dist <= ${NEARBY.RADIUS_M} order by dist`);
  const list = rows.rows;
  const byKind = new Map<string, Poi[]>();
  for (const r of list) byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), { ...r, dist: Math.round(Number(r.dist)) }]);
  return POI_KINDS.map((k) => ({ key: k.key, label: k.label, items: byKind.get(k.key) ?? [] }));
}

/** Vai OSM dati vispār ir ielādēti (citādi atskaitē „dati vēl tiek ielādēti”, nevis „nekā nav”) */
export async function poisLoaded() {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.pois).limit(1);
  return (r?.n ?? 0) > 0;
}

export type Stop = { name: string; dist: number; modes: string[]; routes: string[]; departures: number };

/** Tuvākās pieturas: viena nosaukuma pieturas (abi ielas virzieni) apvienotas */
export async function nearbyStops(lat: number, lon: number): Promise<Stop[]> {
  const t = schema.transitStops;
  const { box, dist } = geo(t, lat, lon, NEARBY.STOP_RADIUS_M);
  const rows = await db
    .select({ name: t.name, dist, modes: t.modes, routes: t.routes, departures: t.departures, lat: t.lat, lon: t.lon })
    .from(t)
    .where(box)
    .orderBy(dist)
    .limit(60);
  // tā paša nosaukuma pieturas līdz ~150 m no tuvākās (abi ielas virzieni, platformas) apvienojam; tālākas – atsevišķi
  const by = new Map<string, Stop & { lat: number; lon: number }>();
  const cos = Math.cos((lat * Math.PI) / 180);
  for (const r of rows) {
    const d = Math.round(Number(r.dist));
    if (d > NEARBY.STOP_RADIUS_M) continue;
    const s = by.get(r.name);
    if (!s) { by.set(r.name, { name: r.name, dist: d, modes: [...r.modes], routes: [...r.routes], departures: r.departures, lat: r.lat, lon: r.lon }); continue; }
    const gap = M_PER_DEG * Math.hypot(r.lat - s.lat, (r.lon - s.lon) * cos);
    if (gap > 150) continue;
    s.modes = [...new Set([...s.modes, ...r.modes])];
    s.routes = [...new Set([...s.routes, ...r.routes])];
    s.departures += r.departures;
  }
  const num = (x: string) => parseInt(x.split(":")[1]) || 999;
  for (const s of by.values()) s.routes.sort((a, b) => a.split(":")[0].localeCompare(b.split(":")[0]) || num(a) - num(b) || a.localeCompare(b));
  const list = [...by.values()].slice(0, NEARBY.STOPS);
  // tuvākā dzelzceļa stacija līdz NEARBY.RAIL_RADIUS_M, ja tās nav sarakstā (stacijas parasti ir tālāk par pieturām)
  if (!list.some((s) => s.modes.includes("rail"))) {
    const g = geo(t, lat, lon, NEARBY.RAIL_RADIUS_M);
    const [r] = await db
      .select({ name: t.name, dist: g.dist, modes: t.modes, routes: t.routes, departures: t.departures, lat: t.lat, lon: t.lon })
      .from(t)
      .where(and(g.box, sql`'rail' = any(${t.modes})`))
      .orderBy(g.dist)
      .limit(1);
    if (r && Number(r.dist) <= NEARBY.RAIL_RADIUS_M) list.push({ ...r, dist: Math.round(Number(r.dist)), modes: [...r.modes], routes: [...r.routes] });
  }
  return list.map(({ lat: _a, lon: _b, ...x }) => x);
}

/** Ēkas energosertifikāts: tā pati iela+numurs un adresē ir sludinājuma pilsēta/novads/ciems; spēkā esošie un jaunākie pirmie */
export async function energyCertFor(l: { address: string | null }, placeNames: (string | null | undefined)[]) {
  const key = l.address ? houseKey(l.address) : null;
  if (!key) return null;
  const names = placeNames.filter((x): x is string => !!x && x.length >= 3).map((x) => slug(x.replace(/\s+(nov|pag)\.?$/i, ""))).filter((x) => /^[a-z0-9-]+$/.test(x));
  if (!names.length) return null;
  const c = schema.energyCerts;
  const rows = await db
    .select()
    .from(c)
    .where(and(eq(c.houseKey, key), sql`(${sql.join(names.map((n) => sql`${c.addrSlug} ~ ${"(^|-)" + n + "(-|$)"}`), sql` or `)})`))
    .orderBy(desc(c.valid), desc(c.issued))
    .limit(5);
  // daudzdzīvokļu mājā sertifikāts var būt arī atsevišķai daļai; ņemam jaunāko spēkā esošo ar klasi
  return rows.find((r) => r.energyClass) ?? null;
}

/** Ēkas dati no VZD darījumiem tajā pašā mājā (būvgads, stāvi, sienu materiāls; CC BY 4.0) */
export async function houseFacts(l: { address: string | null; lat: number | null; lon: number | null; geoPrecision: string | null }) {
  const v = schema.vzdDeals;
  const key = l.address ? houseKey(l.address) : null;
  const exact = l.geoPrecision === "street" && l.lat != null && l.lon != null;
  const near = (dLat: number, dLon: number) =>
    l.lat != null && l.lon != null ? sql`${v.lat} between ${l.lat - dLat} and ${l.lat + dLat} and ${v.lon} between ${l.lon - dLon} and ${l.lon + dLon}` : sql`false`;
  const where = key
    ? and(eq(v.houseKey, key), l.lat != null ? near(0.03, 0.05) : sql`true`)
    : exact ? near(0.0003, 0.0005) : null;
  if (!where) return null;
  const [r] = await db
    .select({ builtYear: v.builtYear, floors: v.floors, material: v.material, n: sql<number>`count(*) over ()` })
    .from(v)
    .where(and(where, sql`(${v.builtYear} is not null or ${v.floors} is not null)`))
    .orderBy(desc(v.day))
    .limit(1);
  return r ?? null;
}
