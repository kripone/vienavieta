// Plūdu risks pēc koordinātām no LVĢMC plūdu riska informācijas sistēmas (PRIS), 3. cikla kartes (2026–2031).
// Tikai precīzām (ielas līmeņa) koordinātām. Rezultātu kešojam tabulā flood_checks (FLOOD.CACHE_DAYS).
// Avots jānorāda (CC BY-NC 4.0); izslēdz ar FLOOD=off.
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { FLOOD } from "./constants";

export type FloodResult = Record<string, number | null>;

async function identify(svc: string, layer: number, lat: number, lon: number): Promise<number | null> {
  const d = 0.001;
  const q = new URLSearchParams({
    geometry: `${lon},${lat}`, geometryType: "esriGeometryPoint", sr: "4326", layers: `all:${layer}`, tolerance: "0",
    mapExtent: `${lon - d},${lat - d},${lon + d},${lat + d}`, imageDisplay: "100,100,96", returnGeometry: "false", f: "json",
  });
  const r = await fetch(`${FLOOD.BASE}${encodeURIComponent(svc)}/MapServer/identify?${q}`, { signal: AbortSignal.timeout(FLOOD.TIMEOUT_MS) });
  if (!r.ok) throw new Error(`LVĢMC ${r.status}`);
  const j = (await r.json()) as { results?: { attributes?: Record<string, string> }[]; error?: unknown };
  if (j.error || !j.results) throw new Error("LVĢMC: nav rezultāta");
  const v = Number(j.results[0]?.attributes?.["Classify.Pixel Value"]);
  return Number.isInteger(v) && v >= 1 && v <= FLOOD.DEPTHS.length ? v : null;
}

/** Dziļuma klase 1–5 katram scenārijam (null = neapplūst) vai null, ja pārbaude nav iespējama. */
export async function floodAt(lat: number, lon: number): Promise<FloodResult | null> {
  if (process.env.FLOOD === "off") return null;
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const [c] = await db.select().from(schema.floodChecks).where(eq(schema.floodChecks.key, key));
  if (c && Date.now() - c.checkedAt.getTime() < FLOOD.CACHE_DAYS * 86_400_000) return c.result;
  const vals = await Promise.all(FLOOD.SCENARIOS.map((s) => identify(s.svc, s.layer, lat, lon)));
  const result: FloodResult = Object.fromEntries(FLOOD.SCENARIOS.map((s, i) => [s.key, vals[i]]));
  await db.insert(schema.floodChecks).values({ key, result })
    .onConflictDoUpdate({ target: schema.floodChecks.key, set: { result, checkedAt: new Date() } });
  return result;
}
