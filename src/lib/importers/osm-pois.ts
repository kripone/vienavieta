// Objekti tuvumā no OpenStreetMap (dati ODbL – „© OpenStreetMap līdzautori” jānorāda).
// Galvenais avots: Geofabrik Latvijas .osm.pbf, ko atsevišķā procesā (scripts/osm-pois-child.mjs) lasām divās kārtās
// (1. – punkti un ceļu (way) objekti pēc POI_KINDS.tags; 2. – vajadzīgo punktu koordinātas ceļu centriem).
// Relācijas (multipoligonus) izlaižam. Palaiž tikai naktī (open-data-sync). Ja lejupielāde neizdodas – Overpass pa kategorijām (serveri bieži pārslogoti).
// Atjauno reizi NEARBY.POI_REFRESH_DAYS dienās; kategorijas ierakstus, ko kārtā vairs neredz, dzēš.
import { createWriteStream } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { setPriority } from "node:os";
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

/**
 * .osm.pbf → POI ieraksti atsevišķā Node procesā ar zemāko prioritāti (scripts/osm-pois-child.mjs), lai faila
 * apstrāde (~140 MB, vairākas minūtes CPU) nebloķētu web servera notikumu cilpu (2026-12-18 tas izraisīja DB taimautus).
 */
export async function poisFromPbf(file: string, started = new Date()): Promise<Row[]> {
  const out = `${file}.json`;
  const script = join(process.cwd(), "scripts", "osm-pois-child.mjs");
  const kinds = JSON.stringify(POI_KINDS.map((k) => ({ key: k.key, tags: k.tags })));
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["--max-old-space-size=384", script, file, out, kinds], { stdio: ["ignore", "ignore", "pipe"] });
    if (child.pid) try { setPriority(child.pid, 19); } catch { /* ne visur atļauts */ }
    let err = "";
    child.stderr?.on("data", (d) => (err = (err + String(d)).slice(-500)));
    const timer = setTimeout(() => child.kill("SIGKILL"), 30 * 60_000);
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(new Error(`osm-pois-child ${code}: ${err}`));
    });
  });
  try {
    const list = JSON.parse(await readFile(out, "utf8")) as Omit<Row, "seenAt">[];
    return list.map((r) => ({ ...r, seenAt: started }));
  } finally {
    await rm(out, { force: true }).catch(() => {});
  }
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
