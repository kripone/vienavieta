// Objekti tuvumā no OpenStreetMap caur Overpass API (dati ODbL – „© OpenStreetMap līdzautori” jānorāda).
// Katra kategorija atsevišķā vaicājumā visai Latvijai; ja neviens serveris neatbild, mēģina nākamajā kārtā.
// Atjauno reizi NEARBY.POI_REFRESH_DAYS dienās; kategorijas ierakstus, ko kārtā vairs neredz, dzēš.
import { and, eq, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { NEARBY, POI_KINDS } from "../constants";

const UA = "VienaVietaBot/1.0 (+https://vienavieta.lv)";
type El = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

async function overpass(filter: string): Promise<El[]> {
  const q = `[out:json][timeout:180];area["ISO3166-1"="LV"][admin_level=2]->.a;${filter}(area.a);out center tags qt;`;
  let last = "";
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
        if (j.remark && /error|timeout/i.test(j.remark)) { last = j.remark; continue; }
        return j.elements;
      }
      last = `${r.status} ${txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 120)}`;
    } catch (e) {
      last = String(e);
    }
  }
  throw new Error(`Overpass: ${last}`);
}

export async function importPois() {
  const started = new Date();
  const counts: Record<string, number> = {};
  for (const k of POI_KINDS) {
    const els = await overpass(k.filter);
    const rows = els
      .map((e) => {
        const p = e.center ?? (e.lat != null && e.lon != null ? { lat: e.lat, lon: e.lon } : null);
        if (!p) return null;
        const name = e.tags?.["name:lv"] || e.tags?.name || null;
        return { id: `${k.key}:${e.type[0]}${e.id}`, kind: k.key, name: name?.slice(0, 120) ?? null, lat: p.lat, lon: p.lon, seenAt: started };
      })
      .filter((x) => x != null);
    for (let i = 0; i < rows.length; i += 1000) {
      await db.insert(schema.pois).values(rows.slice(i, i + 1000)).onConflictDoUpdate({
        target: schema.pois.id,
        set: { kind: sql`excluded.kind`, name: sql`excluded.name`, lat: sql`excluded.lat`, lon: sql`excluded.lon`, seenAt: sql`excluded.seen_at` },
      });
    }
    // tikai pēc veiksmīgas kategorijas kārtas: dzēšam to, kas vairs nav OSM
    if (rows.length) await db.delete(schema.pois).where(and(eq(schema.pois.kind, k.key), lt(schema.pois.seenAt, started)));
    counts[k.key] = rows.length;
    await new Promise((r) => setTimeout(r, 5000)); // pieklājīgi pret Overpass
  }
  return counts;
}
