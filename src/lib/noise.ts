// Troksnis pēc koordinātām no LVĢMC stratēģiskajām trokšņa kartēm (Lden – diennakts vidējais, Lnight – nakts).
// Tikai precīzām koordinātām; kešs tabulā flood_checks ar atslēgu „noise:<lat>,<lon>” (FLOOD.CACHE_DAYS).
// Avots jānorāda (CC BY-NC 4.0); izslēdz ar NOISE=off.
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { FLOOD, NOISE } from "./constants";

/** lden/lnight = intervāla apakšējā robeža dB (75 = > 75), src = NOISE.SOURCES indekss skaļākajam avotam; null = zem kartes sliekšņa. */
export type NoiseResult = { lden: number | null; lnight: number | null; src: number | null };

/** „Lden6569” → 65, „LnightGreaterThan70” → 70 */
export function parseCategory(c: string | undefined): { kind: "lden" | "lnight"; db: number } | null {
  const m = c?.match(/^L(den|night)(?:(\d{2})\d{2}|GreaterThan(\d{2}))$/);
  if (!m) return null;
  return { kind: m[1] === "den" ? "lden" : "lnight", db: Number(m[2] ?? m[3]) };
}

/** „65–69 dB” vai „> 75 dB” */
export const noiseRange = (low: number, top: number) => (low >= top ? `> ${low} dB` : `${low}–${low + 4} dB`);

async function identify(svc: string, layers: string, lat: number, lon: number) {
  const d = 0.002;
  const q = new URLSearchParams({
    geometry: `${lon},${lat}`, geometryType: "esriGeometryPoint", sr: "4326", layers: `all:${layers}`, tolerance: "0",
    mapExtent: `${lon - d},${lat - d},${lon + d},${lat + d}`, imageDisplay: "100,100,96", returnGeometry: "false", f: "json",
  });
  const r = await fetch(`${NOISE.BASE}${svc}/MapServer/identify?${q}`, { signal: AbortSignal.timeout(FLOOD.TIMEOUT_MS) });
  if (!r.ok) throw new Error(`LVĢMC ${r.status}`);
  const j = (await r.json()) as { results?: { attributes?: Record<string, string> }[]; error?: unknown };
  if (j.error || !j.results) throw new Error("LVĢMC: nav rezultāta");
  return j.results.map((x) => parseCategory(x.attributes?.category)).filter((x) => x != null);
}

export async function noiseAt(lat: number, lon: number): Promise<NoiseResult | null> {
  if (process.env.NOISE === "off") return null;
  const key = `noise:${lat.toFixed(4)},${lon.toFixed(4)}`;
  const [c] = await db.select().from(schema.floodChecks).where(eq(schema.floodChecks.key, key));
  if (c && Date.now() - c.checkedAt.getTime() < FLOOD.CACHE_DAYS * 86_400_000) return c.result as NoiseResult;
  const all = await Promise.all(NOISE.SOURCES.map((s) => identify(s.svc, s.layers, lat, lon)));
  const res: NoiseResult = { lden: null, lnight: null, src: null };
  all.forEach((hits, i) => {
    for (const h of hits) {
      if (h.kind === "lden" && (res.lden == null || h.db > res.lden)) { res.lden = h.db; res.src = i; }
      if (h.kind === "lnight" && (res.lnight == null || h.db > res.lnight)) res.lnight = h.db;
    }
  });
  await db.insert(schema.floodChecks).values({ key, result: res })
    .onConflictDoUpdate({ target: schema.floodChecks.key, set: { result: res, checkedAt: new Date() } });
  return res;
}
