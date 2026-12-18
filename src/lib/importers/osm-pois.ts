// Objekti tuvumā no OpenStreetMap (dati ODbL – „© OpenStreetMap līdzautori” jānorāda).
// Galvenais avots: Geofabrik Latvijas .osm.pbf, ko lasām plūsmā divās kārtās (1. – atlasām punktus un ceļu (way)
// objektus pēc POI_KINDS.tags; 2. – tikai vajadzīgo punktu koordinātas ceļu centriem). Relācijas (multipoligonus)
// izlaižam. Ja lejupielāde neizdodas – Overpass pa kategorijām (serveri bieži pārslogoti).
// Atjauno reizi NEARBY.POI_REFRESH_DAYS dienās; kategorijas ierakstus, ko kārtā vairs neredz, dzēš.
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { and, eq, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { NEARBY, POI_KINDS } from "../constants";

const UA = "VienaVietaBot/1.0 (+https://vienavieta.lv)";
type El = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

/** Overpass kļūdas teksts (HTML atbildē pēc „Error”) */
const errText = (txt: string) => {
  const plain = txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return (plain.match(/Error:?.{0,160}/)?.[0] ?? plain.slice(0, 160)).trim();
};

async function overpass(filter: string): Promise<El[]> {
  const q = `[out:json][timeout:180];area["ISO3166-1"="LV"][admin_level=2]->.a;${filter}(area.a);out center tags qt;`;
  const errors: string[] = [];
  // 3 kārtas pa visiem serveriem; starp kārtām pauze (serveri bieži pārslogoti vai ierobežo biežumu)
  for (let round = 0; round < 3; round++) {
    for (const url of NEARBY.OVERPASS) {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
          body: "data=" + encodeURIComponent(q),
          signal: AbortSignal.timeout(240_000),
        });
        const txt = await r.text();
        if (r.ok && txt.startsWith("{")) {
          const j = JSON.parse(txt) as { elements: El[]; remark?: string };
          if (j.remark && /error|timeout/i.test(j.remark)) { errors.push(`${new URL(url).host}: ${j.remark.slice(0, 120)}`); continue; }
          return j.elements;
        }
        errors.push(`${new URL(url).host} ${r.status}: ${errText(txt)}`);
      } catch (e) {
        errors.push(`${new URL(url).host}: ${String(e).slice(0, 100)}`);
      }
    }
    await new Promise((r) => setTimeout(r, 60_000 * (round + 1)));
  }
  throw new Error(`Overpass: ${errors.slice(-3).join(" | ")}`);
}

type Row = { id: string; kind: string; name: string | null; lat: number; lon: number; seenAt: Date };

/** OSM tagi → mūsu kategorija (pirmā atbilstošā) */
export function kindOf(tags: Record<string, string> | undefined): string | null {
  if (!tags) return null;
  for (const k of POI_KINDS) {
    for (const [key, vals] of Object.entries(k.tags)) if ((vals as readonly string[]).includes(tags[key])) return k.key;
  }
  return null;
}

const nameOf = (tags: Record<string, string>) => (tags["name:lv"] || tags.name || "").slice(0, 120) || null;

type OsmItem = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; refs?: number[]; tags?: Record<string, string> };

/** .osm.pbf → POI ieraksti (divas kārtas, atmiņā tikai atlasītie objekti un to punktu koordinātas) */
export async function poisFromPbf(file: string, started = new Date()): Promise<Row[]> {
  const { createOSMStream } = (await import("osm-pbf-parser-node")) as unknown as { createOSMStream: (f: string, o?: object) => AsyncGenerator<OsmItem> };
  const keys = [...new Set(POI_KINDS.flatMap((k) => Object.keys(k.tags))), "name", "name:lv"];
  const opts = { withInfo: false, withTags: { node: keys, way: keys, relation: false } };
  const rows: Row[] = [];
  const ways: { id: number; kind: string; name: string | null; refs: number[] }[] = [];
  const need = new Set<number>();
  for await (const it of createOSMStream(file, opts)) {
    if (it.type === "relation") break; // relācijas nāk beigās
    const kind = kindOf(it.tags);
    if (!kind) continue;
    if (it.type === "node" && it.lat != null && it.lon != null) rows.push({ id: `${kind}:n${it.id}`, kind, name: nameOf(it.tags!), lat: it.lat, lon: it.lon, seenAt: started });
    else if (it.type === "way" && it.refs?.length) {
      ways.push({ id: it.id, kind, name: nameOf(it.tags!), refs: it.refs });
      for (const r of it.refs) need.add(r);
    }
  }
  const coords = new Map<number, [number, number]>();
  if (need.size) {
    for await (const it of createOSMStream(file, { withInfo: false, withTags: false })) {
      if (!it.type) continue; // galvene
      if (it.type !== "node") break; // punkti nāk pirmie
      if (need.has(it.id)) coords.set(it.id, [it.lat!, it.lon!]);
    }
  }
  for (const w of ways) {
    // apgabala centrs = punktu robežu centrs (pietiek attālumam līdz objektam)
    let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180, n = 0;
    for (const r of w.refs) {
      const c = coords.get(r);
      if (!c) continue;
      n++;
      if (c[0] < minLat) minLat = c[0];
      if (c[0] > maxLat) maxLat = c[0];
      if (c[1] < minLon) minLon = c[1];
      if (c[1] > maxLon) maxLon = c[1];
    }
    if (n) rows.push({ id: `${w.kind}:w${w.id}`, kind: w.kind, name: w.name, lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2, seenAt: started });
  }
  return rows;
}

async function save(rows: Row[], kinds: string[], started: Date) {
  for (let i = 0; i < rows.length; i += 1000) {
    await db.insert(schema.pois).values(rows.slice(i, i + 1000)).onConflictDoUpdate({
      target: schema.pois.id,
      set: { kind: sql`excluded.kind`, name: sql`excluded.name`, lat: sql`excluded.lat`, lon: sql`excluded.lon`, seenAt: sql`excluded.seen_at` },
    });
  }
  // tikai kategorijām, kuras šoreiz saņēmām: dzēšam to, kas vairs nav OSM
  for (const k of kinds) await db.delete(schema.pois).where(and(eq(schema.pois.kind, k), lt(schema.pois.seenAt, started)));
}

async function importFromPbf(started: Date) {
  const file = join(tmpdir(), `vv-latvia-${Date.now()}.osm.pbf`);
  try {
    const r = await fetch(NEARBY.PBF_URL, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15 * 60_000) });
    if (!r.ok || !r.body) throw new Error(`Geofabrik ${r.status}`);
    await pipeline(Readable.fromWeb(r.body as never), createWriteStream(file));
    const rows = await poisFromPbf(file, started);
    const counts: Record<string, number> = {};
    for (const x of rows) counts[x.kind] = (counts[x.kind] ?? 0) + 1;
    if (rows.length < 1000) throw new Error(`PBF: par maz objektu (${rows.length})`);
    await save(rows, Object.keys(counts), started);
    return { source: "geofabrik", ...counts };
  } finally {
    await rm(file, { force: true }).catch(() => {});
  }
}

async function importFromOverpass(started: Date) {
  const counts: Record<string, number> = {};
  for (const k of POI_KINDS) {
    const els = await overpass(k.filter);
    const rows = els
      .map((e) => {
        const p = e.center ?? (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null);
        if (!p) return null;
        return { id: `${k.key}:${e.type[0]}${e.id}`, kind: k.key, name: e.tags ? nameOf(e.tags) : null, lat: p.lat, lon: p.lon, seenAt: started };
      })
      .filter((x) => x != null);
    if (rows.length) await save(rows, [k.key], started);
    counts[k.key] = rows.length;
    await new Promise((r) => setTimeout(r, 5000)); // pieklājīgi pret Overpass
  }
  return { source: "overpass", ...counts };
}

export async function importPois() {
  const started = new Date();
  try {
    return await importFromPbf(started);
  } catch (e) {
    console.error("[osm] PBF neizdevās, mēģinām Overpass:", e);
    return await importFromOverpass(started);
  }
}
