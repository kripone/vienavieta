// Ēku energosertifikāti no BIS reģistra (data.gov.lv, CC0; CSV ~30 MB, atjauno katru dienu).
// Sasaistei ar sludinājumu glabājam mājas atslēgu (houseKey kā VZD) un visas adreses „slug” (pilsēta/pagasts).
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ENERGY_CERTS } from "../constants";
import { slug } from "./ss-rss";
import { houseKey } from "../vzd-key";
import { csvRows } from "./vzd";

const UA = "VienaVietaBot/1.0 (+https://vienavieta.lv)";
type Cert = typeof schema.energyCerts.$inferInsert;

const num = (s: string) => {
  const v = Number(String(s).replace(",", "."));
  return s !== "" && Number.isFinite(v) ? v : null;
};
const year = (s: string) => {
  const v = num(s);
  return v && v > 1500 && v < 2100 ? Math.round(v) : null;
};
const day = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/** Viena CSV rinda → ieraksts (null, ja nav adreses ar mājas numuru) */
export function mapCert(r: Record<string, string>): Cert | null {
  const address = (r.Objekta_adrese || "").split(";")[0].trim();
  if (!address || !r.Dokumenta_numurs) return null;
  // „Rīga, Ziedu iela 10” vai „Ādažu nov., Ādaži, Ziedu iela 3”: iela = pirmā daļa ar ciparu
  const street = address.split(",").map((x) => x.trim()).find((x) => /\d/.test(x) && !/^LV-\d{4}$/.test(x));
  const key = street ? houseKey(street) : null;
  if (!key) return null;
  const cls = (r.Ekas_energoefektivitates_klase || "").trim().toUpperCase();
  const floors = num(r.Virszemes_stavu_skaits);
  return {
    id: r.Dokumenta_numurs.slice(0, 80),
    kind: (r.Dokumenta_veids || "").slice(0, 80),
    valid: /ir spēkā/i.test(r.Statuss || ""),
    issued: day(r.Izdosanas_datums),
    validTo: day(r.Deriguma_termins),
    address: address.slice(0, 200),
    addrSlug: slug(address),
    houseKey: key,
    buildingType: (r.Ekas_veids || "").slice(0, 120) || null,
    energyClass: /^[A-G]\+?$/.test(cls) ? cls : null,
    heatingKwhM2: num(r.Energija_apkurei_kwh_m_2_gada),
    primaryKwhM2: num(r.Primara_neatjaunojama_energija),
    builtYear: year(r.Buves_gads),
    rebuiltYear: year(r.Parbuves_gads),
    floors: floors && floors > 0 && floors < 100 ? Math.round(floors) : null,
    areaM2: num(r.Kopeja_platiba_m2),
  };
}

async function csvUrl() {
  const r = await fetch(`https://data.gov.lv/dati/api/3/action/package_show?id=${ENERGY_CERTS.PACKAGE}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`data.gov.lv ${r.status}`);
  const j = (await r.json()) as { result: { resources: { url: string; format: string }[] } };
  const u = j.result.resources.find((x) => /csv/i.test(x.format))?.url;
  if (!u) throw new Error("energosertifikātu CSV nav atrasts");
  return u;
}

export async function importEnergyCerts() {
  const url = await csvUrl();
  let batch: Cert[] = [];
  let rows = 0, saved = 0;
  const flush = async () => {
    if (!batch.length) return;
    // vienā partijā viens id tikai vienreiz (ON CONFLICT prasība)
    const uniq = [...new Map(batch.map((b) => [b.id, b])).values()];
    await db.insert(schema.energyCerts).values(uniq).onConflictDoUpdate({
      target: schema.energyCerts.id,
      set: Object.fromEntries(
        ["kind", "valid", "issued", "valid_to", "address", "addr_slug", "house_key", "building_type", "energy_class", "heating_kwh_m2", "primary_kwh_m2", "built_year", "rebuilt_year", "floors", "area_m2"].map((c) => [
          c.replace(/_(\w)/g, (_, x) => x.toUpperCase()),
          sql.raw(`excluded.${c}`),
        ]),
      ),
    });
    saved += uniq.length;
    batch = [];
  };
  for await (const r of csvRows(url)) {
    rows++;
    const c = mapCert(r);
    if (!c) continue;
    batch.push(c);
    if (batch.length >= 1000) await flush();
  }
  await flush();
  return { rows, saved };
}
