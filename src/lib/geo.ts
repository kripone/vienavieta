// Ģeogrāfiskie tuvuma filtri ("pie jūras", "mežā") — dati no OpenStreetMap (ODbL),
// iebūvēti repo, nevis vaicāti no ārējiem API meklēšanas laikā.
import { sql, type Column, type SQL } from "drizzle-orm";
import { COAST_POINTS } from "./geo/coastline";
import { FOREST_POLYS, FOREST_SPOTS } from "./geo/forest-data";

/** "Pie jūras": sludinājums līdz 2 km no krasta līnijas. */
export const NEAR_SEA_KM = 2;
/** "Tuvu jūrai" / "netālu no jūras": sludinājums līdz 5 km no krasta līnijas. */
export const NEAR_SEA_CLOSE_KM = 5;
/** "Mežā": sludinājums meža teritorijā vai līdz 500 m no meža malas. */
export const NEAR_FOREST_KM = 0.5;

const KM_PER_DEG_LAT = 111.2;
/** Garuma grāda kilometri ~57° platumā (Latvija/Lietuva). */
const KM_PER_DEG_LON = 111.2 * 0.55;

/**
 * SQL nosacījums "līdz `km` no jūras krasta": attālums no sludinājuma koordinātām
 * līdz tuvākajam krasta punktam (COAST_POINTS, ik pēc ~1 km). Sludinājumi bez
 * koordinātām šim nosacījumam neatbilst (salīdzinājums ar NULL ir NULL).
 * Kvadrātu summa, nevis sqrt — ātrāk un pietiekami precīzi 2–5 km robežai.
 */
export function nearSeaCondition(lat: SQL | Column, lon: SQL | Column, km: number): SQL {
  const vals = COAST_POINTS.map(([la, lo]) => `(${la},${lo})`).join(",");
  const lim = km * km;
  // Vispirms lēts režģa filtrs (2026-12-19): rūtiņas 0,05° × 0,1° (~5,5 × 6 km) krasta tuvumā. Bez tā
  // „exists” pret visiem krasta punktiem izpildījās katram sludinājumam, un meklēšana „pie jūras” ilga >60 s.
  const cells = coastCells(km).join(",");
  return sql`(floor(${lat} * 20)::int * 1000 + floor(${lon} * 10)::int) in (${sql.raw(cells)}) and exists (select 1 from (values ${sql.raw(vals)}) as c(la, lo) where (${lat} - c.la) * (${lat} - c.la) * 12365 + (${lon} - c.lo) * (${lon} - c.lo) * 3741 < ${lim})`;
}

const cellCache = new Map<number, number[]>();
/** Režģa rūtiņu atslēgas (floor(lat·20)·1000 + floor(lon·10)), kas ir ≤ km no kāda krasta punkta. */
function coastCells(km: number): number[] {
  const hit = cellCache.get(km);
  if (hit) return hit;
  const dLat = km / 111 + 0.001;
  const dLon = km / 62 + 0.001;
  const set = new Set<number>();
  for (const [la, lo] of COAST_POINTS) {
    for (let a = Math.floor((la - dLat) * 20); a <= Math.floor((la + dLat) * 20); a++)
      for (let b = Math.floor((lo - dLon) * 10); b <= Math.floor((lo + dLon) * 10); b++) set.add(a * 1000 + b);
  }
  const out = [...set];
  cellCache.set(km, out);
  return out;
}

/** Vai punkts ir gredzena iekšpusē (staru metode). Gredzens: [platums, garums] virsotnes. */
function pointInRing(lat: number, lon: number, ring: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [laI, loI] = ring[i];
    const [laJ, loJ] = ring[j];
    if (loI > lon !== loJ > lon && lat < ((laJ - laI) * (lon - loI)) / (loJ - loI) + laI) inside = !inside;
  }
  return inside;
}

/** Īsākais attālums (km) no punkta līdz gredzena malai (punkta–nogriežņa attālums). */
function distToRingKm(lat: number, lon: number, ring: ReadonlyArray<readonly [number, number]>): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [la1, lo1] = ring[j];
    const [la2, lo2] = ring[i];
    // nogrieznis plaknē (km), ar platuma vidējo kosinusu
    const x = (lon - lo1) * KM_PER_DEG_LON;
    const y = (lat - la1) * KM_PER_DEG_LAT;
    const dx = (lo2 - lo1) * KM_PER_DEG_LON;
    const dy = (la2 - la1) * KM_PER_DEG_LAT;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : (x * dx + y * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = x - t * dx;
    const py = y - t * dy;
    const d = Math.sqrt(px * px + py * py);
    if (d < best) best = d;
  }
  return best;
}

// --- Meža telpiskais indekss (režģis) ---
// Poligonu ir ~12 tūkstoši + ~20 tūkstoši mazo plankumu; pilna skenēšana katram
// sludinājumam būtu lēna, tāpēc tie tiek salikti režģa šūnās (0,1° × 0,15°).
// Katrs ieraksts nonāk visās šūnās, ko skar tā norobežojošais taisnstūris,
// paplašināts par GRID_PAD_KM — tāpēc vaicājumam pietiek ar vienu šūnu.
// GRID_PAD_KM = 1 km: isNearForest ar maxKm līdz 1 km ir precīzs; lielākam
// maxKm tiek izmantota pilna skenēšana (pašlaik nekur nelieto).
const CELL_LAT = 0.1;
const CELL_LON = 0.15;
const GRID_PAD_KM = 1;
type GridEntry = { k: 0; i: number } | { k: 1; i: number }; // 0 = poligons, 1 = mazais plankums
let grid: Map<string, GridEntry[]> | null = null;

function getGrid(): Map<string, GridEntry[]> {
  if (grid) return grid;
  const g = new Map<string, GridEntry[]>();
  const add = (minLa: number, minLo: number, maxLa: number, maxLo: number, e: GridEntry) => {
    const la0 = Math.floor(minLa / CELL_LAT);
    const la1 = Math.floor(maxLa / CELL_LAT);
    const lo0 = Math.floor(minLo / CELL_LON);
    const lo1 = Math.floor(maxLo / CELL_LON);
    for (let a = la0; a <= la1; a++) {
      for (let b = lo0; b <= lo1; b++) {
        const key = `${a}:${b}`;
        const arr = g.get(key);
        if (arr) arr.push(e);
        else g.set(key, [e]);
      }
    }
  };
  const dLa = GRID_PAD_KM / KM_PER_DEG_LAT;
  const dLo = GRID_PAD_KM / KM_PER_DEG_LON;
  FOREST_POLYS.forEach((p, i) => {
    const b = p.bbox;
    add(b[0] - dLa, b[1] - dLo, b[2] + dLa, b[3] + dLo, { k: 0, i });
  });
  FOREST_SPOTS.forEach((s, i) => {
    const r = s[2] + GRID_PAD_KM;
    const rLa = r / KM_PER_DEG_LAT;
    const rLo = r / KM_PER_DEG_LON;
    add(s[0] - rLa, s[1] - rLo, s[0] + rLa, s[1] + rLo, { k: 1, i });
  });
  grid = g;
  return g;
}

/**
 * Vai punkts ir mežā vai līdz `maxKm` no meža malas. Lielie meži — poligoni
 * (iekšpusē vai līdz maxKm no malas); mazie meža gabali (< 1 ha) — apļi
 * (centrs + rādiuss, kas sedz visu gabalu).
 */
export function isNearForest(lat: number, lon: number, maxKm: number = NEAR_FOREST_KM): boolean {
  const dLat = maxKm / KM_PER_DEG_LAT;
  const dLon = maxKm / KM_PER_DEG_LON;
  const test = (cell: GridEntry[] | undefined): boolean => {
    if (!cell) return false;
    for (const e of cell) {
      if (e.k === 0) {
        const p = FOREST_POLYS[e.i];
        const b = p.bbox;
        if (lat < b[0] - dLat || lat > b[2] + dLat || lon < b[1] - dLon || lon > b[3] + dLon) continue;
        const ring = p.rings[0];
        if (!ring || ring.length < 3) continue;
        if (pointInRing(lat, lon, ring)) return true;
        if (distToRingKm(lat, lon, ring) <= maxKm) return true;
      } else {
        const s = FOREST_SPOTS[e.i];
        const d = Math.hypot((lat - s[0]) * KM_PER_DEG_LAT, (lon - s[1]) * KM_PER_DEG_LON);
        if (d <= s[2] + maxKm) return true;
      }
    }
    return false;
  };
  if (maxKm <= GRID_PAD_KM) {
    return test(getGrid().get(`${Math.floor(lat / CELL_LAT)}:${Math.floor(lon / CELL_LON)}`));
  }
  // reti: lielākam rādiusam — pilna skenēšana bez režģa
  return test([...FOREST_POLYS.map((_, i) => ({ k: 0 as const, i })), ...FOREST_SPOTS.map((_, i) => ({ k: 1 as const, i }))]);
}
