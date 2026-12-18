// Objekti tuvumā no OpenStreetMap caur Overpass API (dati ODbL – „© OpenStreetMap līdzautori” jānorāda).
// Katra kategorija atsevišķā vaicājumā visai Latvijai; ja neviens serveris neatbild, mēģina nākamajā kārtā.
// Atjauno reizi NEARBY.POI_REFRESH_DAYS dienās; kategorijas ierakstus, ko kārtā vairs neredz, dzēš.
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
