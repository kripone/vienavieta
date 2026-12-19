// Atvērto datu ielāde īpašuma atskaitei (lietotājs 2026-12-18): OSM objekti tuvumā, GTFS pieturas, energosertifikāti.
// 2 min pēc starta, tad ik stundu pārbauda, kuram avotam pienācis laiks (crawl_state). Neveiksmes gadījumā
// mēģina vēlreiz pēc 6 h. Izslēdz ar OPEN_DATA=off.
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { CADASTRE, ENERGY_CERTS, GTFS, NEARBY } from "./constants";

const RETRY_MS = 6 * 3600_000;
const JOBS: { name: string; every: number; night?: boolean; notBefore?: number; run: () => Promise<object>; complete?: (r: Record<string, unknown> | null | undefined) => boolean }[] = [
  { name: "open:gtfs", every: GTFS.REFRESH_HOURS * 3600_000, run: async () => (await import("./importers/gtfs")).importGtfs(),
    // nepilna kārta (kāds avots kļūdains vai tukšs) – nav pabeigta
    complete: (r: Record<string, unknown> | null | undefined) => !!r && [r.rs, r.atd, r.vivi].every((v) => typeof v === "number" && v > 0) },
  { name: "open:energy-certs", every: ENERGY_CERTS.REFRESH_HOURS * 3600_000, run: async () => (await import("./importers/energy-certs")).importEnergyCerts() },
  // OSM: smags (PBF ~140 MB) – atsevišķā procesā un tikai naktī 02–05 UTC; izslēdz ar OSM_IMPORT=off
  // VZD kadastrs (~700 MB ZIP, ~1,5 milj. īpašumu): atsevišķā procesā, naktī, reizi mēnesī; izslēdz ar CADASTRE_IMPORT=off
  ...(process.env.CADASTRE_IMPORT === "off" ? [] : [{ name: "open:cadastre", every: CADASTRE.REFRESH_DAYS * 86_400_000, night: true, notBefore: Date.parse(CADASTRE.NOT_BEFORE), run: async () => (await import("./importers/cadastre")).importCadastre() }]),
  ...(process.env.OSM_IMPORT === "off" ? [] : [{ name: "open:osm-pois", every: NEARBY.POI_REFRESH_DAYS * 86_400_000, night: true, run: async () => (await import("./importers/osm-pois")).importPois() }]),
];

let running = false;
let firstRound = true; // pirmajā kārtā pēc starta neveiksmīgos mēģina uzreiz (pēc izvietošanas)
export async function runOpenDataSync(force?: string) {
  if (running) return;
  running = true;
  try {
    for (const j of JOBS) {
      if (force && force !== j.name) continue;
      const h = new Date().getUTCHours();
      if (!force && j.night && (h < 2 || h >= 5)) continue;
      if (!force && j.notBefore && Date.now() < j.notBefore) continue;
      const [st] = await db.select().from(schema.crawlState).where(sql`${schema.crawlState.name} = ${j.name}`);
      const now = Date.now();
      const okAt = j.complete && !j.complete(st?.lastResult) ? 0 : st?.lastFullAt?.getTime() ?? 0;
      const triedAt = st?.lastQuickAt?.getTime() ?? 0;
      // nakts darbiem atkārtojuma pauzi neņemam vērā – tos ierobežo nakts logs (citādi nepaspēj, 2026-12-19)
      if (!force && (now - okAt < j.every || (!firstRound && !j.night && now - triedAt < RETRY_MS))) continue;
      const t0 = Date.now();
      let result: Record<string, unknown>;
      let ok = true;
      try {
        result = { ...(await j.run()), ms: Date.now() - t0 };
        if (j.complete && !j.complete(result)) ok = false;
      } catch (e) {
        ok = false;
        result = { error: String(e).slice(0, 300) };
      }
      console.log(`[open-data] ${j.name}`, result);
      const at = new Date();
      const set = ok ? { lastFullAt: at, lastQuickAt: at, lastResult: result } : { lastQuickAt: at, lastResult: result };
      await db.insert(schema.crawlState).values({ name: j.name, ...set }).onConflictDoUpdate({ target: schema.crawlState.name, set });
    }
  } finally {
    running = false;
    firstRound = false;
  }
}

export function startOpenDataSync() {
  if (process.env.OPEN_DATA === "off") return;
  setTimeout(() => {
    void runOpenDataSync().catch((e) => console.error("[open-data]", e));
    setInterval(() => void runOpenDataSync().catch((e) => console.error("[open-data]", e)), 3600_000);
  }, 2 * 60_000); // GTFS un sertifikāti ir viegli (10–40 s); OSM tikai naktī
}
