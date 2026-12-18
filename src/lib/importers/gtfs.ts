// Sabiedriskā transporta pieturas no GTFS (CC0): Rīgas Satiksme (data.gov.lv, jaunākais mēneša fails), ATD
// (starppilsētu un vietējās nozīmes autobusi) un Vivi (vilcieni). Katrai pieturai: maršruti, transporta veidi un atiešanu skaits parastā darbdienā.
// Atjauno reizi GTFS.REFRESH_HOURS stundās; avota pieturas, kas vairs nav failā, dzēš.
import { and, eq, lt, sql } from "drizzle-orm";
import { unzipSync } from "fflate";
import { db, schema } from "@/db";
import { GTFS } from "../constants";
import { parseCsvLine } from "./vzd";

const UA = "VienaVietaBot/1.0 (+https://vienavieta.lv)";

/** GTFS route_type → mūsu veids (arī paplašinātie kodi) */
export function modeOf(t: number): string {
  if (t === 0 || t === 900 || (t >= 900 && t < 1000)) return "tram";
  if (t === 11 || t === 800) return "trolley";
  if (t === 2 || t === 1 || (t >= 100 && t < 200) || (t >= 400 && t < 500)) return "rail";
  if (t >= 200 && t < 300) return "coach";
  return "bus";
}

function rows(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const head = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const c = parseCsvLine(lines[i]);
    const o: Record<string, string> = {};
    head.forEach((h, j) => (o[h] = (c[j] ?? "").trim()));
    out.push(o);
  }
  return out;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Aktīvie servisi dienā d (calendar + calendar_dates) */
function activeServices(cal: Record<string, string>[], dates: Record<string, string>[], d: Date) {
  const day = ymd(d), wd = DAYS[d.getUTCDay()];
  const nd = (x: string) => x.replace(/\D/g, ""); // „2026-12-18” → „20261218”
  const s = new Set(cal.filter((c) => c[wd] === "1" && nd(c.start_date) <= day && nd(c.end_date) >= day).map((c) => c.service_id));
  for (const x of dates) {
    if (nd(x.date) !== day) continue;
    if (x.exception_type === "1") s.add(x.service_id);
    if (x.exception_type === "2") s.delete(x.service_id);
  }
  return s;
}

export type StopRow = typeof schema.transitStops.$inferInsert;

/** GTFS zip → pieturu ieraksti (bez datubāzes; testējams) */
export const lastGtfsStats: Record<string, Record<string, unknown>> = {};
export function parseGtfs(zip: Uint8Array, source: string, now = new Date()): StopRow[] {
  const need = new Set(["stops.txt", "routes.txt", "trips.txt", "stop_times.txt", "calendar.txt", "calendar_dates.txt"]);
  const files = unzipSync(zip, { filter: (f) => need.has(f.name.split("/").pop()!) });
  const get = (n: string) => {
    const k = Object.keys(files).find((f) => f.split("/").pop() === n);
    return k ? new TextDecoder().decode(files[k]) : "";
  };
  const cal = get("calendar.txt") ? rows(get("calendar.txt")) : [];
  const dates = get("calendar_dates.txt") ? rows(get("calendar_dates.txt")) : [];
  // parasta darbdiena: nākamās 14 dienas, darbdiena ar visvairāk aktīvajiem servisiem (svētki izkrīt)
  let services = new Set<string>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const s = activeServices(cal, dates, d);
    if (s.size > services.size) services = s;
  }
  // maršruta nosaukumi: numurs; ja tā nav (vilcieni) – galapunkti no garā nosaukuma („Aizkraukle - Rīga” → abi)
  const routes = new Map(rows(get("routes.txt")).map((r) => [r.route_id, {
    names: r.route_short_name ? [r.route_short_name] : (r.route_long_name || "").split(/\s+[-–]\s+/).map((x) => x.trim()).filter(Boolean),
    mode: modeOf(Number(r.route_type)),
  }]));
  const trips = new Map<string, string>();
  for (const t of rows(get("trips.txt"))) if (services.has(t.service_id)) trips.set(t.trip_id, t.route_id);
  // stop_times var būt liels – lasām rindas bez objektiem
  const st = get("stop_times.txt").replace(/^\uFEFF/, "").split(/\r?\n/);
  const h = parseCsvLine(st[0]).map((x) => x.trim().toLowerCase());
  const iTrip = h.indexOf("trip_id"), iStop = h.indexOf("stop_id"), iPick = h.indexOf("pickup_type");
  if (iTrip < 0 || iStop < 0) throw new Error(`${source}: stop_times galvene ${h.join("|").slice(0, 120)}`);
  const agg = new Map<string, { n: number; routes: Set<string>; modes: Set<string> }>();
  for (let i = 1; i < st.length; i++) {
    if (!st[i]) continue;
    const c = (st[i].includes('"') ? parseCsvLine(st[i]) : st[i].split(",")).map((x) => x.trim());
    const rid = trips.get(c[iTrip]);
    if (!rid || (iPick >= 0 && c[iPick] === "1")) continue; // nav reiss šajā dienā / neiekāpj
    const r = routes.get(rid);
    let a = agg.get(c[iStop]);
    if (!a) agg.set(c[iStop], (a = { n: 0, routes: new Set(), modes: new Set() }));
    a.n++;
    if (r) for (const n of r.names) a.routes.add(`${r.mode}:${n}`);
    if (r) a.modes.add(r.mode);
  }
  const stopRows = rows(get("stops.txt"));
  lastGtfsStats[source] = { files: Object.keys(files).length, calendar: cal.length, calendarDates: dates.length, services: services.size, trips: trips.size, stopTimes: st.length, stopsWithTrips: agg.size, stops: stopRows.length, stHead: h.join("|").slice(0, 120), stSample: st[1]?.slice(0, 120), stopSample: JSON.stringify(stopRows[0]).slice(0, 200) };
  if (!services.size) lastGtfsStats[source].sample = JSON.stringify({ cal: cal[0], date: dates[0] }).slice(0, 400);
  const out: StopRow[] = [];
  for (const s of stopRows) {
    if (s.location_type && s.location_type !== "0") continue;
    const lat = Number(s.stop_lat), lon = Number(s.stop_lon);
    if (!(lat > 55 && lat < 58.2 && lon > 20.8 && lon < 28.5)) continue;
    const a = agg.get(s.stop_id);
    if (!a) continue; // darbdienā neapkalpota
    const num = (x: string) => parseInt(x.split(":")[1]) || 999;
    const sortNum = (x: string, y: string) => x.split(":")[0].localeCompare(y.split(":")[0]) || num(x) - num(y) || x.localeCompare(y);
    out.push({
      id: `${source}:${s.stop_id}`,
      source,
      name: s.stop_name.replace(/^[\s"„“]+|[\s"”“]+$/g, "").slice(0, 120),
      lat, lon,
      modes: [...a.modes],
      // galapunkts, kas sakrīt ar pašu pieturu, nav virziens
      routes: [...a.routes].filter((x) => x.split(":")[1] !== s.stop_name.replace(/^[\s"„“]+|[\s"”“]+$/g, "")).sort(sortNum).slice(0, 40),
      departures: a.n,
      seenAt: now,
    });
  }
  return out;
}

async function rsUrl() {
  const r = await fetch(`https://data.gov.lv/dati/api/3/action/package_show?id=${GTFS.RS_PACKAGE}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`data.gov.lv ${r.status}`);
  const j = (await r.json()) as { result: { resources: { url: string; created: string; format: string }[] } };
  const zips = j.result.resources.filter((x) => /zip/i.test(x.format) || /\.zip$/i.test(x.url)).sort((a, b) => b.created.localeCompare(a.created));
  if (!zips[0]) throw new Error("RS GTFS nav atrasts");
  return zips[0].url;
}

async function download(url: string) {
  const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(5 * 60_000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return new Uint8Array(await r.arrayBuffer());
}

async function save(source: string, list: StopRow[], started: Date) {
  for (let i = 0; i < list.length; i += 1000) {
    await db.insert(schema.transitStops).values(list.slice(i, i + 1000)).onConflictDoUpdate({
      target: schema.transitStops.id,
      set: { name: sql`excluded.name`, lat: sql`excluded.lat`, lon: sql`excluded.lon`, modes: sql`excluded.modes`, routes: sql`excluded.routes`, departures: sql`excluded.departures`, seenAt: sql`excluded.seen_at` },
    });
  }
  if (list.length > 50) await db.delete(schema.transitStops).where(and(eq(schema.transitStops.source, source), lt(schema.transitStops.seenAt, started)));
}

/** Ielādē abus avotus; katra avota kļūda neaptur otru. */
export async function importGtfs() {
  const res: Record<string, number | string> = {};
  for (const [source, url] of [["rs", null], ["atd", GTFS.ATD_URL], ["vivi", GTFS.VIVI_URL]] as const) {
    const started = new Date();
    try {
      const list = parseGtfs(await download(url ?? (await rsUrl())), source, started);
      await save(source, list, started);
      res[source] = list.length;
      if (!list.length) res[`${source}Stats`] = JSON.stringify(lastGtfsStats[source] ?? {});
    } catch (e) {
      res[source] = String(e).slice(0, 200);
    }
  }
  return res;
}
