// Kadastra dati vietnei (tabula cad_props, src/lib/importers/cadastre.ts): meklēšana pēc kadastra numura.
import { sql } from "drizzle-orm";
import { db } from "@/db";

export type CadLookup = {
  kind: string; address: string | null; houseAddress: string | null; flatM2: string | null; buildingM2: string | null; landM2: number | null;
  floor: number | null; floors: number | null; builtYear: number | null; buildingUse: string | null; landUse: string | null;
  cadValue: number | null; cadValueType: string | null; buildingNr: string | null; placeId: number | null; searchHref: string | null;
};

/** Īpašums pēc kadastra numura + mūsu vieta (pilsēta/novads pēc adreses) novērtējumam */
export async function cadastreLookup(nr: string): Promise<CadLookup | null> {
  const r = (await db.execute<Record<string, unknown>>(sql`select * from cad_props where pro_nr = ${nr}`).catch(() => ({ rows: [] }))).rows[0];
  if (!r) return null;
  const address = (r.address as string | null) ?? null;
  const parts = address?.split(",").map((x) => x.trim()) ?? [];
  const houseAddress = parts.length ? [parts[0].replace(/\s+-\s*\S+$/, ""), ...parts.slice(1)].join(", ") : null;
  // vieta: pēdējā adreses daļa (pilsēta) vai pagasts/novads – mūsu places pēc nosaukuma
  let placeId: number | null = null;
  for (const name of parts.slice(1).reverse()) {
    const p = (await db.execute<{ id: number }>(sql`select id from places where lower(name) = lower(${name}) or lower(name) = lower(${name.replace(/\s+(pag|nov)\.?$/i, "")}) order by (kind = 'city') desc, id limit 1`)).rows[0];
    if (p) { placeId = p.id; break; }
  }
  const kind = String(r.kind);
  const isFlat = kind.includes("ietvaros") || kind.startsWith("Dzīvokļa") || kind.startsWith("Paātrināti");
  const ptype = isFlat ? "Dzīvoklis" : r.building_m2 ? "Māja" : "Zeme";
  const searchHref = placeId ? `/?${new URLSearchParams({ cat: "property", ptype, deal: "sell", loc: `p:${placeId}`, sort: "cheap" })}` : null;
  return {
    kind, address, houseAddress, flatM2: (r.flat_m2 as string | null) ?? null, buildingM2: (r.building_m2 as string | null) ?? null, landM2: (r.land_m2 as number | null) ?? null,
    floor: (r.floor as number | null) ?? null, floors: (r.floors as number | null) ?? null, builtYear: (r.built_year as number | null) ?? null,
    buildingUse: (r.building_use as string | null) ?? null, landUse: (r.land_use as string | null) ?? null,
    cadValue: (r.cad_value as number | null) ?? null, cadValueType: (r.cad_value_type as string | null) ?? null, buildingNr: (r.building_nr as string | null) ?? null,
    placeId, searchHref,
  };
}
