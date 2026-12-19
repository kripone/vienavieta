// VZD Kadastra informācijas sistēmas atvērtie teksta dati (data.gov.lv, CC BY 4.0) → tabula cad_props
// (viena rinda katram īpašumam) un listings.cad_nr / cad_building (lietotājs 2026-12-19: kadastra numurs
// sludinājumos un novērtējums pēc kadastra numura). Īpašnieku datu atvērtajos datos nav.
// Smags (6 ZIP ~700 MB, ~1,5 milj. īpašumu): darbojas ATSEVIŠĶĀ procesā (scripts/cadastre-child.ts) ievākšanas
// datorā, naktī, reizi CADASTRE.REFRESH_DAYS. XML lasām plūsmā (`unzip -p`), regulārām izteiksmēm pa ierakstiem.
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { setPriority } from "node:os";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { CADASTRE } from "../constants";
import { houseKey } from "../vzd-key";
import { slug } from "./ss-rss";

type Rec = {
  kind: string;
  prem?: string; // dzīvoklim – telpu grupa (17)
  parcels: string[];
  blds: string[];
  land?: number;
  landUse?: string;
  flatM2?: number;
  floor?: number;
  address?: string;
  addrB?: string;
  addrP?: string;
  hk?: string; // mājas atslēga sasaistei
  towns?: string[];
  value?: number;
  valueType?: string;
};
type Bld = { area?: number; floors?: number; year?: number; use?: string };

const tag = (s: string, name: string) => {
  const i = s.indexOf(`<${name}>`);
  if (i < 0) return undefined;
  const j = s.indexOf(`</${name}>`, i);
  return j < 0 ? undefined : s.slice(i + name.length + 2, j);
};
// V8 apakšvirknes (slice) tur atmiņā visu lielo XML gabalu – glabājamās vērtības nokopējam; atkārtotās – internējam
const own = (s: string) => Buffer.from(s, "utf8").toString("utf8");
const pool = new Map<string, string>();
const intern = (s: string | undefined) => {
  if (s == null) return undefined;
  let v = pool.get(s);
  if (!v) { v = own(s); pool.set(v, v); }
  return v;
};
const num = (v: string | undefined) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Katram ierakstam (…</itemTag>) visos ZIP XML failos izsauc fn ar ieraksta tekstu. */
async function eachItem(zip: string, itemTag: string, fn: (s: string) => void) {
  const close = `</${itemTag}>`;
  const child = spawn("unzip", ["-p", zip], { stdio: ["ignore", "pipe", "ignore"] });
  let buf = "";
  child.stdout.setEncoding("utf8");
  for await (const chunk of child.stdout as AsyncIterable<string>) {
    buf += chunk;
    let k: number;
    let from = 0;
    while ((k = buf.indexOf(close, from)) >= 0) {
      fn(buf.slice(from, k));
      from = k + close.length;
    }
    buf = buf.slice(from);
  }
}

async function download(url: string, file: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30 * 60_000) });
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} ${url}`);
  await pipeline(Readable.fromWeb(r.body as never), createWriteStream(file));
}

/** Resursu adreses no CKAN (failu nosaukumi var mainīties): numurs nosaukuma sākumā → url */
async function resources(): Promise<Map<string, string>> {
  const r = await fetch(`https://data.gov.lv/dati/api/3/action/package_show?id=${CADASTRE.PACKAGE}`);
  const d = (await r.json()) as { result: { resources: { name: string; url: string }[] } };
  return new Map(d.result.resources.map((x) => [x.name.split(".")[0].trim(), x.url]));
}

function fmtAddress(a: string, withFlat: boolean) {
  const street = tag(a, "Street"), house = tag(a, "House"), flat = tag(a, "Apartment");
  const town = tag(a, "Town"), village = tag(a, "Village"), parish = tag(a, "Parish"), county = tag(a, "County");
  const first = [street, house].filter(Boolean).join(" ") + (withFlat && flat ? ` - ${flat}` : "");
  const rest = town ? [town] : [village, parish, county].filter(Boolean);
  return { text: [first, ...rest].filter(Boolean).join(", "), first: [street, house].filter(Boolean).join(" "), towns: [town, village, parish].filter(Boolean).map((x) => slug(x!.replace(/\s+(pag|nov)\.?$/i, ""))) };
}

/** ZIP faili (atslēgas "1","3","5","6","7","10") → īpašumu ieraksti un vajadzīgās būves */
export async function parseCadastre(files: Record<string, string>) {
    const recs = new Map<string, Rec>();
    const premTo = new Map<string, string>(), parcelTo = new Map<string, string>(), bldTo = new Map<string, string>();
    const bldNeeded = new Set<string>();
    // 1) īpašumi un to sastāvs
    await eachItem(files["1"], "PropertyItemData", (s) => {
      const nr = tag(s, "ProCadastreNr");
      const kind = tag(s, "PropertyKind");
      if (!nr || !kind) return;
      const rec: Rec = { kind: intern(kind)!, parcels: [], blds: [] };
      for (const m of s.matchAll(/<ObjectCadastreNrData>(\d+)<\/ObjectCadastreNrData>/g)) {
        const o = own(m[1]);
        if (o.length === 17) { rec.prem ??= o; }
        else if (o.length === 14) rec.blds.push(o);
        else if (o.length === 11) rec.parcels.push(o);
      }
      if (rec.prem) { premTo.set(rec.prem, nr); bldNeeded.add(rec.prem.slice(0, 14)); }
      else { for (const p of rec.parcels) parcelTo.set(p, nr); for (const b of rec.blds) { bldTo.set(b, nr); bldNeeded.add(b); } }
      recs.set(own(nr), rec);
    });
    // 6) telpu grupas: platība, stāvs
    await eachItem(files["6"], "PremiseGroupItemData", (s) => {
      const nr = premTo.get(tag(s, "PremiseGroupCadastreNr") ?? "");
      if (!nr) return;
      const r = recs.get(nr)!;
      r.flatM2 = num(tag(s, "PremiseGroupArea"));
      r.floor = num(tag(s, "PremiseGroupBuildingFloor"));
    });
    // 3) zemes vienības: platība, lietošanas mērķis
    await eachItem(files["3"], "ParcelItemData", (s) => {
      const nr = parcelTo.get(tag(s, "ParcelCadastreNr") ?? "");
      if (!nr) return;
      const r = recs.get(nr)!;
      r.land = (r.land ?? 0) + (num(tag(s, "ParcelArea")) ?? 0);
      r.landUse ??= intern(tag(s, "LandPurposeKindName"));
    });
    // 5) būves (tikai vajadzīgās)
    const blds = new Map<string, Bld>();
    await eachItem(files["5"], "BuildingItemData", (s) => {
      const b = tag(s, "BuildingCadastreNr");
      if (!b || !bldNeeded.has(b)) return;
      blds.set(own(b), { area: num(tag(s, "BuildingArea")), floors: num(tag(s, "BuildingGroundFloors")), year: num(tag(s, "BuildingExploitYear")), use: intern(tag(s, "BuildingUseKindName")) });
    });
    // 7) adreses
    await eachItem(files["7"], "AddressItemData", (s) => {
      const o = tag(s, "ObjectCadastreNr"), type = tag(s, "ObjectType");
      const a = tag(s, "AddressData");
      if (!o || !a) return;
      const nr = type === "PREMISE GROUP" ? premTo.get(o) : type === "BUILDING" ? bldTo.get(o) : type === "PARCEL" ? parcelTo.get(o) : undefined;
      if (!nr) return;
      const r = recs.get(nr)!;
      const f = fmtAddress(a, type === "PREMISE GROUP");
      if (type === "PREMISE GROUP") r.address = own(f.text);
      else if (type === "BUILDING") r.addrB ??= own(f.text);
      else r.addrP ??= own(f.text);
      if (!r.hk && f.first) { const k = houseKey(f.first); r.hk = k ? own(k) : undefined; r.towns = f.towns.map((t) => intern(t)!); }
    });
    // 10) kadastrālā vērtība īpašumam (universālā, citādi fiskālā)
    await eachItem(files["10"], "ValuationItemData", (s) => {
      if (tag(s, "ObjectType") !== "PROPERTY") return;
      const r = recs.get(tag(s, "ObjectCadastreNr") ?? "");
      if (!r) return;
      for (const row of s.split("</ValuationRowData>")) {
        const type = tag(row, "ValueType"), v = num(tag(row, "PropertyCadastralValue") ?? tag(row, "ObjectCadastralValue"));
        if (v == null) continue;
        if (type === "univ" || (type === "fisc" && r.valueType !== "univ")) { r.value = Math.round(v); r.valueType = type === "univ" ? "univ" : "fisc"; }
      }
    });
    return { recs, blds };
}

export async function runCadastreImport() {
  const t0 = Date.now();
  const urls = await resources();
  const dir = await mkdtemp(join(tmpdir(), "cad-"));
  const files: Record<string, string> = {};
  try {
    for (const n of ["1", "3", "5", "6", "7", "10"]) {
      const u = urls.get(n);
      if (!u) throw new Error(`nav resursa ${n}`);
      files[n] = join(dir, `${n}.zip`);
      await download(u, files[n]);
    }
    const { recs, blds } = await parseCadastre(files);
    await rm(dir, { recursive: true, force: true });

    // ierakstām jaunā tabulā un apmainām vienā transakcijā
    await db.execute(sql`drop table if exists cad_props_new`);
    await db.execute(sql`create table cad_props_new (like cad_props including all)`);
    let batch: Rec[] = [], keys: string[] = [], written = 0;
    const flush = async () => {
      if (!batch.length) return;
      const rows = batch.map((r, i) => {
        const main = r.prem ? r.prem.slice(0, 14) : [...r.blds].sort((a, b) => (blds.get(b)?.area ?? 0) - (blds.get(a)?.area ?? 0))[0];
        const b = main ? blds.get(main) : undefined;
        const n = (v: number | undefined, max: number) => (v != null && v >= 0 && v <= max ? v : null);
        return sql`(${keys[i]}, ${r.kind}, ${r.address ?? r.addrB ?? r.addrP ?? null}, ${r.prem ?? r.parcels[0] ?? null}, ${main ?? null},
          ${n(r.land, 2e9)}, ${n(r.flatM2, 999999)}, ${n(b?.area, 9999999)}, ${n(r.floor, 200)}, ${n(b?.floors, 200)}, ${n(b?.year, 2100)},
          ${b?.use ?? null}, ${r.landUse ?? null}, ${n(r.value, 2e9)}, ${r.valueType ?? null})`;
      });
      await db.execute(sql`insert into cad_props_new (pro_nr, kind, address, main_obj, building_nr, land_m2, flat_m2, building_m2, floor, floors, built_year, building_use, land_use, cad_value, cad_value_type)
        values ${sql.join(rows, sql`, `)} on conflict do nothing`);
      written += batch.length;
      batch = []; keys = [];
    };
    for (const [nr, r] of recs) {
      batch.push(r); keys.push(nr);
      if (batch.length >= CADASTRE.BATCH) await flush();
    }
    await flush();
    if (written < CADASTRE.MIN_ROWS) throw new Error(`par maz īpašumu (${written}) – tabulu neaizstājam`);
    await db.transaction(async (tx) => {
      await tx.execute(sql`drop table cad_props`);
      await tx.execute(sql`alter table cad_props_new rename to cad_props`);
      await tx.execute(sql`alter index if exists cad_props_new_pkey rename to cad_props_pkey`);
    });

    // sludinājumu sasaiste: mājas atslēga + pilsēta/ciems/pagasts
    const ls = await db.execute<{ id: string; address: string; ptype: string | null; place: string | null; region: string | null }>(sql`
      select l.id, l.address, l.property_type ptype, p.name place, r.name region from listings l
      left join places p on p.id = l.place_id left join regions r on r.id = p.region_id
      where l.status = 'active' and l.kind = 'property' and l.address is not null`);
    const want = new Map<string, string[]>(); // atslēga → sludinājumu id
    const lkeys = new Map<string, string[]>();
    for (const l of ls.rows) {
      const hk = houseKey(l.address);
      if (!hk) continue;
      const towns = [l.place, l.region].filter(Boolean).map((x) => slug(x!.replace(/\s+(pag|nov)\.?$/i, "")));
      const ks = towns.map((t) => `${hk}|${t}`);
      lkeys.set(l.id, ks);
      for (const k of ks) want.set(k, [...(want.get(k) ?? []), l.id]);
    }
    const flatsAt = new Map<string, string>(), housesAt = new Map<string, string[]>();
    for (const [nr, r] of recs) {
      if (!r.hk || !r.towns) continue;
      for (const t of r.towns) {
        const k = `${r.hk}|${t}`;
        if (!want.has(k)) continue;
        if (r.prem) flatsAt.set(k, r.prem.slice(0, 14));
        else housesAt.set(k, [...(housesAt.get(k) ?? []), nr]);
      }
    }
    const upd: { id: string; nr: string | null; b: string | null }[] = [];
    for (const l of ls.rows) {
      const ks = lkeys.get(l.id);
      if (!ks) continue;
      const isFlat = l.ptype === "Dzīvoklis" || l.ptype === "Istaba";
      let nr: string | null = null, b: string | null = null;
      for (const k of ks) {
        if (isFlat) b ??= flatsAt.get(k) ?? null;
        else { const h = housesAt.get(k); if (h?.length === 1 && !nr) nr = h[0]; }
      }
      if (nr || b) upd.push({ id: l.id, nr, b });
    }
    await db.execute(sql`update listings set cad_nr = null, cad_building = null where cad_nr is not null or cad_building is not null`);
    for (let i = 0; i < upd.length; i += 500) {
      const part = upd.slice(i, i + 500);
      await db.execute(sql`update listings l set cad_nr = v.nr, cad_building = v.b
        from (values ${sql.join(part.map((u) => sql`(${u.id}, ${u.nr}, ${u.b})`), sql`, `)}) v(id, nr, b) where l.id::text = v.id`);
    }
    return { props: written, listings: upd.length, withNr: upd.filter((u) => u.nr).length, ms: Date.now() - t0 };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Palaiž importu atsevišķā Node procesā (lielāka atmiņa, zemākā prioritāte) un atgriež tā rezultātu. */
export function importCadastre(): Promise<object> {
  return new Promise((resolve, reject) => {
    const script = join(process.cwd(), "scripts", "cadastre-child.ts");
    const child = spawn(process.execPath, ["--max-old-space-size=4096", "--import", "tsx", script], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
    if (child.pid) try { setPriority(child.pid, 19); } catch { /* ne visur atļauts */ }
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    child.on("close", (code) => {
      const last = out.trim().split("\n").at(-1) ?? "";
      if (code === 0) { try { resolve(JSON.parse(last)); } catch { resolve({ out: last.slice(0, 300) }); } }
      else reject(new Error(`cadastre-child ${code}: ${err.slice(-500)}`));
    });
  });
}
