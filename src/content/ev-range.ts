// Elektroauto nobraukums ar vienu uzlādi pēc ražotāja (WLTP) datiem (lietotājs 2026-12-18).
// Avoti: ražotāju preses materiāli un tehniskās lapas (tesla.com, audi-mediacenter.com, skoda-storyboard.com),
// Wikipedia modeļu specifikāciju tabulas. Ierakstām TIKAI WLTP skaitļus, ko avots tā nosauc; NEDC/EPA neņemam.
// Ja avotā dots diapazons (TEL–TEH, riepu/disku izmērs), glabājam abus galus.
// Atslēga "Marka|Modelis" kā mūsu katalogā (tāpat kā MODEL_INFO).
//
// Nezināmas versijas: `gaps` – gadi, kuros modelim ir versijas bez pārbaudīta WLTP skaitļa (piem., Leaf e+ 62 kWh).
// Tad, ja versija nav zināma, rādām tikai „līdz X km”, nevis diapazonu (apakšējā robeža varētu būt nepareiza).
// `noBody` – virsbūves, kurām dati neattiecas (EQE/EQS SUV ar to pašu modeļa nosaukumu).
//
// Jaunu modeli pievieno tikai ar pārbaudītu avotu. Nezināmu skaitli neraksta.

export type EvVariant = {
  /** versijas nosaukums (rādām, ja atlasīta viena) */
  n: string;
  /** gadi [no, līdz]; līdz = null → joprojām ražo */
  y: [number, number | null];
  /** akumulatora ietilpība kWh (bruto vai neto – atlasē ±5 kWh) */
  kwh?: number;
  /** komplektācija no listings.trim (Long Range, Performance, VZ, RS…) */
  t?: string;
  /** kopējā jauda kW (atlase ±15 % pēc listings.power_kw) */
  kw?: number;
  /** WLTP km [min, max] */
  km: [number, number];
};
export type EvModel = { v: EvVariant[]; gaps?: [number, number | null][]; noBody?: string[] };

const V = (n: string, y: [number, number | null], km: number | [number, number], o: { kwh?: number; t?: string; kw?: number } = {}): EvVariant =>
  ({ n, y, km: typeof km === "number" ? [km, km] : km, ...o });

export const EV_RANGE: Record<string, EvModel> = {
  // --- 2026-12-19: avots ev-database.org (WLTP TEL/TEH = [min, max]) un ražotāju lapas ---
  "Tesla|Model S": {
    // ev-database.org/car/1194, /1323, /1404, /3383; goingelectric.de (Plaid 611, Performance 639)
    v: [
      V("Long Range", [2019, 2020], 624, { kwh: 100 }),
      V("Long Range Plus", [2020, 2021], 652, { kwh: 100 }),
      V("Performance", [2019, 2021], 639, { kwh: 100, t: "Performance" }),
      V("Dual Motor", [2022, 2025], [634, 649], { kwh: 100 }),
      V("Plaid", [2022, null], 611, { kwh: 100, t: "Plaid" }),
      V("AWD", [2025, null], 744, { kwh: 100 }),
    ],
  },
  "Tesla|Model X": {
    // ev-database.org/car/1198, /1325, /1407, /3385
    v: [
      V("Long Range", [2019, 2020], 507, { kwh: 100 }),
      V("Long Range Plus", [2020, 2021], 561, { kwh: 100 }),
      V("Dual Motor", [2022, 2025], 576, { kwh: 100 }),
      V("AWD", [2025, null], 600, { kwh: 100 }),
    ],
    // Plaid nav pārbaudīts
    gaps: [[2022, 2025]],
  },
  "Kia|EV6": {
    // ev-database.org/car/1481, /1482, /3028, /3029; Kia (insideevs.com 2021-07)
    v: [
      V("77,4 kWh RWD", [2021, 2024], 528, { kwh: 77, kw: 168 }),
      V("77,4 kWh AWD", [2021, 2024], 506, { kwh: 77, kw: 239 }),
      V("84 kWh RWD", [2024, null], [558, 583], { kwh: 84 }),
      V("84 kWh AWD", [2024, null], 546, { kwh: 84 }),
    ],
    // 58 kWh un GT nav pārbaudīti
    gaps: [[2021, null]],
  },
  "Peugeot|208": {
    // ev-database.org/car/1583, /1948, /1949
    v: [
      V("50 kWh", [2022, 2025], [349, 362], { kwh: 50 }),
      V("51 kWh", [2023, null], [398, 409], { kwh: 51 }),
    ],
    gaps: [[2019, 2021]],
  },
  "Mercedes-Benz|EQB": {
    // ev-database.org/car/1664, /1559, /1989
    v: [
      V("250", [2022, 2023], [433, 475], { kwh: 67 }),
      V("300 4MATIC", [2022, 2023], [394, 423], { kwh: 67 }),
      V("300 4MATIC", [2023, null], [396, 467], { kwh: 67 }),
    ],
    // 250+ un 350 4MATIC nav pārbaudīti
    gaps: [[2022, null]],
  },
  "Mercedes-Benz|EQA": {
    // ev-database.org/car/1147, /1697, /1984
    v: [
      V("250", [2021, 2022], [398, 429], { kwh: 67 }),
      V("250", [2022, null], [455, 496], { kwh: 67 }),
    ],
    gaps: [[2021, null]],
  },
  "Polestar|4": {
    // ev-database.org/car/1841, /1842; polestar.com specifikācijas (viens motors 200 kW, divi 2×200 kW)
    v: [
      V("Long Range Single Motor", [2024, null], [600, 620], { kwh: 100, kw: 200 }),
      V("Long Range Dual Motor", [2024, null], [500, 590], { kwh: 100, kw: 400 }),
    ],
  },
  "BMW|i3": {
    // ev-database.org/car/1145, /1149 (i3 / i3s 120 Ah); BMW preses relīze 2018-09
    v: [V("120 Ah", [2018, 2022], [283, 310], { kwh: 42 })],
    gaps: [[2013, 2018]],
  },
  "Volkswagen|Golf": {
    // e-Golf: ev-database.org/car/1087
    v: [V("e-Golf", [2017, 2021], [215, 233], { kwh: 36 })],
    gaps: [[2014, 2017]],
  },
  "BMW|iX3": {
    // ev-database.org/car/1136, /1535; BMW preses relīze
    v: [V("80 kWh", [2020, 2024], [453, 472], { kwh: 80 })],
  },
  "Volvo|EX30": {
    // ev-database.org/car/1909, /1910; volvocars.com (Twin Motor Performance 450)
    v: [
      V("Single Motor", [2023, null], [336, 344], { kwh: 51 }),
      V("Single Motor Extended Range", [2023, null], [471, 476], { kwh: 69 }),
      V("Twin Motor Performance", [2023, null], 450, { kwh: 69 }),
    ],
  },
  "Toyota|bZ4X": {
    // ev-database.org/car/1564, /1565
    v: [
      V("FWD", [2022, 2025], [442, 516], { kwh: 71 }),
      V("AWD", [2022, 2025], [415, 461], { kwh: 71 }),
    ],
    gaps: [[2025, null]],
  },
  "Tesla|Model 3": {
    v: [
      V("Standard Range", [2019, 2020], 381, { kwh: 50 }),
      V("Standard Range Plus", [2019, 2021], 448, { kwh: 54 }),
      V("Mid Range", [2018, 2019], 457, { kwh: 62 }),
      V("Long Range AWD", [2018, 2020], 560, { kwh: 75, t: "Long Range" }),
      V("Long Range AWD", [2021, 2023], 614, { kwh: 82, t: "Long Range" }),
      V("Performance", [2019, 2023], 567, { kwh: 82, t: "Performance" }),
      V("RWD", [2021, 2023], 491, { kwh: 60 }),
      V("RWD", [2024, null], [513, 554], { kwh: 60 }),
      V("Long Range AWD", [2024, null], 629, { kwh: 78, t: "Long Range" }),
      V("Long Range RWD", [2024, null], 750, { kwh: 78, t: "Long Range" }),
      V("Performance", [2024, null], 571, { kwh: 78, t: "Performance" }),
    ],
  },
  "Tesla|Model Y": {
    v: [
      V("Long Range AWD", [2021, 2024], 533, { kwh: 81, t: "Long Range" }),
      V("Performance", [2021, 2024], 514, { kwh: 81, t: "Performance" }),
      V("RWD", [2022, 2024], [430, 455], { kwh: 60 }),
      V("Long Range AWD", [2025, null], 600, { kwh: 81, t: "Long Range" }),
      V("Long Range RWD", [2025, null], 657, { kwh: 81, t: "Long Range" }),
      V("Performance", [2025, null], 580, { kwh: 82, t: "Performance" }),
    ],
    // 2025+ bāzes RWD skaitlis nav pārbaudīts
    gaps: [[2025, null]],
  },
  "Audi|e-tron": {
    v: [
      V("50 quattro", [2019, 2022], [276, 336], { kwh: 71 }),
      V("55 quattro", [2018, 2019], [358, 417], { kwh: 95 }),
      V("55 quattro", [2020, 2022], [365, 444], { kwh: 95 }),
      V("S quattro", [2021, 2022], [369, 444], { kwh: 95, t: "S" }),
      // no 2023 – Q8 e-tron (sludinājumos bieži kā „e-tron”)
      V("Q8 50 e-tron", [2023, 2025], [458, 505], { kwh: 95 }),
      V("Q8 55 e-tron", [2023, 2025], [582, 600], { kwh: 114 }),
      V("SQ8 e-tron", [2023, 2025], [494, 513], { kwh: 114 }),
    ],
  },
  "Audi|Q8 e-tron": {
    v: [
      V("50 e-tron", [2023, 2025], [458, 505], { kwh: 95 }),
      V("55 e-tron", [2023, 2025], [582, 600], { kwh: 114 }),
      V("SQ8 e-tron", [2023, 2025], [494, 513], { kwh: 114 }),
    ],
  },
  "Audi|Q4 e-tron": {
    v: [
      V("35 e-tron", [2021, 2024], 341, { kwh: 55 }),
      V("40 e-tron", [2021, 2024], 509, { kwh: 82 }),
      V("45 e-tron quattro", [2021, 2024], 490, { kwh: 82 }),
      V("50 e-tron quattro", [2021, 2024], 485, { kwh: 82 }),
      V("40 e-tron", [2024, null], [388, 404], { kwh: 63 }),
      V("45 e-tron", [2024, null], [518, 544], { kwh: 82 }),
      V("45/55 e-tron quattro", [2024, null], [492, 515], { kwh: 82 }),
    ],
  },
  "Volkswagen|ID.3": {
    v: [
      V("Pure", [2020, 2023], 330, { kwh: 48 }),
      V("Pro", [2020, 2023], 420, { kwh: 62 }),
      V("Pro S", [2020, 2023], 550, { kwh: 82 }),
      V("Pure", [2024, null], [386, 388], { kwh: 55 }),
      V("Pro", [2024, null], [431, 433], { kwh: 62 }),
      V("Pro S", [2024, null], 559, { kwh: 82 }),
    ],
  },
  "Volkswagen|ID.4": {
    v: [
      V("Pure", [2021, null], [341, 364], { kwh: 55 }),
      V("Pro / GTX", [2021, 2023], [506, 546], { kwh: 82 }),
      V("Pro / GTX", [2024, null], [512, 572], { kwh: 82 }),
    ],
  },
  "Volkswagen|ID.5": {
    v: [
      V("Pro", [2022, 2023], 553, { kwh: 82 }),
      V("GTX", [2022, 2023], 529, { kwh: 82, t: "GTX" }),
      V("Pro / GTX", [2024, null], [512, 572], { kwh: 82 }),
    ],
  },
  "Volkswagen|ID.7": {
    v: [
      V("Pro", [2023, null], [615, 621], { kwh: 77 }),
      V("Pro S", [2023, null], 702, { kwh: 86 }),
      V("GTX", [2024, null], 577, { kwh: 86, t: "GTX" }),
    ],
  },
  "Škoda|Enyaq": {
    v: [
      V("50", [2021, 2023], 340, { kwh: 55 }),
      V("60", [2021, 2023], 390, { kwh: 62 }),
      V("80", [2021, 2023], [510, 548], { kwh: 82 }),
      V("80x", [2021, 2023], [460, 468], { kwh: 82 }),
      V("RS", [2022, 2023], 460, { kwh: 82, t: "RS" }),
      V("60", [2024, null], 434, { kwh: 63 }),
      V("85", [2024, null], [566, 581], { kwh: 82 }),
      V("85x", [2024, null], 544, { kwh: 82 }),
      V("RS", [2024, null], 562, { kwh: 82, t: "RS" }),
    ],
  },
  "Cupra|Born": {
    v: [
      V("58 kWh", [2021, 2024], [373, 426], { kwh: 58 }),
      V("77 kWh", [2021, 2024], [495, 551], { kwh: 77 }),
      V("59 kWh e-Boost", [2024, null], [365, 428], { kwh: 59 }),
      V("77 kWh e-Boost", [2024, null], [487, 560], { kwh: 77 }),
      V("VZ", [2024, null], [508, 599], { kwh: 79, t: "VZ" }),
    ],
  },
  "Nissan|Leaf": {
    v: [V("40 kWh", [2018, null], 274, { kwh: 40 })],
    // 24/30 kWh (līdz 2017) un e+ 62 kWh – WLTP skaitļi nav pārbaudīti
    gaps: [[2011, null]],
  },
  "Hyundai|Kona": {
    // ev-database.org/car/1126, /1204, /1129, /1239 (2026-12-19)
    v: [
      V("64 kWh", [2018, 2023], [449, 484], { kwh: 64 }),
      V("39 kWh", [2018, 2023], [289, 290], { kwh: 39 }),
      V("65,4 kWh", [2023, null], 490, { kwh: 65 }),
    ],
    // 2023+ 48,4 kWh nav pārbaudīts
    gaps: [[2023, null]],
  },
  "Hyundai|Ioniq": {
    v: [V("38,3 kWh", [2019, 2022], 311, { kwh: 38 })],
    gaps: [[2016, 2019]],
  },
  "Hyundai|Ioniq 5": {
    v: [
      V("58 kWh RWD", [2021, 2024], 384, { kwh: 58 }),
      V("58 kWh AWD", [2021, 2024], 360, { kwh: 58 }),
      V("72,6 kWh RWD", [2021, 2024], [451, 481], { kwh: 73 }),
      V("72,6 kWh AWD", [2021, 2024], [430, 460], { kwh: 73 }),
      V("N", [2023, null], 448, { kwh: 84, t: "N" }),
    ],
    // 77,4 kWh (2023–2024) un 84 kWh RWD/AWD (no 2024) nav pārbaudīti
    gaps: [[2023, null]],
  },
  "Kia|Niro": {
    v: [
      V("39 kWh", [2019, 2022], 288, { kwh: 39 }),
      V("64 kWh", [2019, 2022], 455, { kwh: 64 }),
      V("64,8 kWh", [2022, null], 463, { kwh: 65 }),
    ],
  },
  "BMW|i4": {
    v: [
      V("eDrive35", [2022, null], 490, { kwh: 70 }),
      V("eDrive40", [2021, null], [493, 590], { kwh: 84 }),
      V("M50", [2021, 2024], [416, 510], { kwh: 84 }),
      V("M60", [2025, null], [433, 550], { kwh: 84 }),
    ],
    gaps: [[2023, null]], // xDrive40
  },
  "BMW|iX": {
    v: [
      V("xDrive40", [2021, 2025], [372, 425], { kwh: 77 }),
      V("xDrive50", [2021, 2025], [549, 630], { kwh: 112 }),
      V("M60", [2022, 2025], 566, { kwh: 112 }),
      V("xDrive60", [2026, null], 700, { kwh: 113 }),
      V("M70", [2026, null], 600, { kwh: 113 }),
    ],
    gaps: [[2026, null]], // xDrive45
  },
  "Porsche|Taycan": {
    v: [
      V("Taycan (79 kWh)", [2020, 2024], 431, { kwh: 79 }),
      V("Taycan (93 kWh)", [2020, 2024], 484, { kwh: 93 }),
      V("4S (79 kWh)", [2020, 2024], 408, { kwh: 79 }),
      V("4S (93 kWh)", [2020, 2024], 464, { kwh: 93 }),
      V("Turbo", [2020, 2024], 452, { kwh: 93 }),
      V("Turbo S", [2020, 2024], 416, { kwh: 93 }),
    ],
    gaps: [[2024, null]],
  },
  "Mercedes-Benz|EQE": {
    v: [
      V("EQE 300 / 350", [2022, null], [550, 639], { kwh: 90 }),
      V("EQE 350+", [2022, null], [545, 660], { kwh: 90 }),
      V("EQE 350 4MATIC", [2022, null], [507, 597], { kwh: 90 }),
      V("EQE 500 4MATIC", [2022, null], [505, 596], { kwh: 90 }),
      V("AMG EQE 43", [2022, null], [463, 534], { kwh: 90 }),
      V("AMG EQE 53", [2022, null], [459, 526], { kwh: 90 }),
    ],
    noBody: ["Apvidus"],
  },
  "Mercedes-Benz|EQS": {
    v: [
      V("EQS 450+", [2021, null], 785, { kwh: 108 }),
      V("EQS 450 4MATIC", [2022, null], 685, { kwh: 108 }),
      V("EQS 580 4MATIC", [2021, null], 676, { kwh: 108 }),
      V("AMG EQS 53", [2022, null], 586, { kwh: 108 }),
    ],
    gaps: [[2022, null]], // EQS 500 4MATIC
    noBody: ["Apvidus"],
  },
  "Mercedes-Benz|EQC": { v: [V("EQC 400 4MATIC", [2019, 2023], 417, { kwh: 80 })] },
  "Ford|Mustang Mach-E": {
    v: [
      V("Standard Range RWD", [2021, 2022], 440, { kwh: 76 }),
      V("Standard Range AWD", [2021, 2022], 400, { kwh: 76 }),
      V("Extended Range RWD", [2021, 2022], 610, { kwh: 99 }),
      V("Extended Range AWD", [2021, 2022], 540, { kwh: 99 }),
      V("GT", [2021, 2022], 500, { kwh: 99, t: "GT" }),
      V("Standard Range RWD", [2023, 2025], 470, { kwh: 78 }),
      V("Standard Range AWD", [2023, 2025], 435, { kwh: 78 }),
      V("Extended Range RWD", [2023, 2025], 600, { kwh: 99 }),
      V("Extended Range AWD", [2023, 2025], 550, { kwh: 99 }),
      V("GT", [2023, 2025], 515, { kwh: 99, t: "GT" }),
    ],
  },
  "Polestar|2": {
    v: [
      V("Standard Range Single Motor", [2021, 2023], 473, { kwh: 69 }),
      V("Long Range Single Motor", [2021, 2023], 540, { kwh: 78 }),
      V("Long Range Dual Motor", [2021, 2023], 481, { kwh: 78 }),
    ],
  },
  "Jaguar|I-Pace": { v: [V("EV400", [2018, 2024], 470, { kwh: 90 })] },
  "Renault|Zoe": {
    v: [
      V("Z.E. 40", [2016, 2019], 300, { kwh: 41 }),
      V("Z.E. 50", [2019, 2024], 395, { kwh: 52 }),
    ],
    gaps: [[2012, 2016]], // 22 kWh – tikai NEDC
  },
  "Volvo|XC40": {
    v: [
      V("P8 / Twin (78 kWh)", [2020, 2023], 418, { kwh: 78 }),
      V("Single Motor (69 kWh)", [2022, 2023], 425, { kwh: 69 }),
      V("Single Motor (69 kWh)", [2023, null], 474, { kwh: 69 }),
      V("Single Motor Extended Range", [2023, null], 569, { kwh: 82 }),
      V("Twin Motor (82 kWh)", [2023, null], 536, { kwh: 82 }),
    ],
  },
};

/** Reālā nobraukuma aplēse no WLTP: vasarā ~17 % mazāk, ziemā ~30 % mazāk.
 *  Pamatojums: Which? testos reālais nobraukums vidēji 18 % zem WLTP, What Car? vasarā 14,8 % zem WLTP,
 *  ziemā vēl ~18 % mazāk nekā vasarā (src/content/data-method.ts). Tā ir aplēse, nevis mērījums. */
export const EV_REAL = { SUMMER: 0.83, WINTER: 0.7 };

export type EvRange = {
  /** WLTP km: min un max no atbilstošajām versijām */
  min: number;
  max: number;
  /** viena versija atlasīta */
  variant: string | null;
  /** versija nav zināma un datiem ir robi – rādām tikai „līdz max” */
  upTo: boolean;
};

export function evRange(
  make: string | null | undefined,
  model: string | null | undefined,
  l: { year?: number | null; batteryKwh?: number | null; trim?: string | null; body?: string | null; title?: string | null; powerKw?: number | null },
): EvRange | null {
  if (!make || !model || !l.year) return null;
  const m = EV_RANGE[`${make}|${model}`];
  if (!m || (l.body && m.noBody?.includes(l.body))) return null;
  const y = l.year;
  const inYears = ([a, b]: [number, number | null]) => y >= a && (b == null || y <= b);
  let c = m.v.filter((v) => inYears(v.y));
  if (!c.length) return null;
  let known = false; // versija noteikta pēc sludinājuma faktiem
  if (l.batteryKwh) {
    let k = c.filter((v) => v.kwh != null && Math.abs(v.kwh - l.batteryKwh!) <= 5);
    // vairākas tuvas (50 un 51 kWh) → tuvākā
    const best = Math.min(...k.map((v) => Math.abs(v.kwh! - l.batteryKwh!)));
    k = k.filter((v) => Math.abs(v.kwh! - l.batteryKwh!) === best);
    if (k.length) { c = k; known = true; }
    // akumulators neatbilst nevienai pārbaudītajai versijai, un ir nepārbaudītas versijas (piem., Leaf e+ 62 kWh) → nezinām
    else if (m.gaps?.some(inYears)) return null;
  }
  // jauda: Polestar 4 200 kW = viens motors, 400 kW = divi
  if (l.powerKw && c.some((v) => v.kw)) {
    const p = c.filter((v) => v.kw && Math.abs(v.kw - l.powerKw!) <= v.kw * 0.15);
    if (p.length) { c = p; known = true; }
  }
  // versijas apzīmējums virsrakstā („Q4 e-tron 50 quattro” → „50 e-tron quattro”): visiem versijas vārdiem jābūt virsrakstā
  if (l.title && c.length > 1) {
    const words = new Set(l.title.toLowerCase().split(/[\s,()]+/));
    const t = c.filter((v) => {
      const toks = v.n.toLowerCase().split(/\s+/).filter((w) => w && w !== "e-tron" && !/^(awd|rwd)$/.test(w));
      return toks.length > 0 && toks.every((w) => w.split("/").some((x) => words.has(x)));
    });
    if (t.length && t.length < c.length) { c = t; known = true; }
  }
  if (l.trim) {
    const t = c.filter((v) => v.t === l.trim);
    if (t.length) { c = t; known = true; }
  }
  const min = Math.min(...c.map((v) => v.km[0]));
  const max = Math.max(...c.map((v) => v.km[1]));
  const one = new Set(c.map((v) => v.n)).size === 1;
  // sašaurināts pēc akumulatora vai komplektācijas → zināmā versija; citādi, ja ir nepārbaudītas versijas, tikai „līdz”
  const gap = Boolean(m.gaps?.some(inYears)) && !known;
  return { min, max, variant: one && !gap ? c[0].n : null, upTo: gap };
}

export const roundKm = (km: number) => Math.round(km / 10) * 10;
