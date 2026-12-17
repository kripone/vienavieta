// VIN → marka pēc WMI (pirmie 3 simboli) un ārējie dekoderi, kuros apmeklētājs
// pats ievada / atver VIN un redz rūpnīcas komplektāciju.
// Šī lapa NEKO neielādē no dekoderiem pati un neapej robotu pārbaudes —
// tā tikai parāda pareizo saiti ar jau ievadītu VIN, tāpat kā tirgusdati.lv poga.
// carVertical saite pievienojama, kad līgums ir parakstīts (affiliate ID).

export type VinDecoder = { name: string; note: string; url: (vin: string) => string; direct: boolean };

export type VinBrand = { make: string; specDecoders: VinDecoder[]; historyDecoders: VinDecoder[] };

/** 1. KOMPLEKTĀCIJA — kas auto ir no rūpnīcas (modelis, gads, dzinējs, opcijas). */
const genericSpecDecoders: VinDecoder[] = [
  { name: "NHTSA vPIC", note: "ASV oficiālais dekoders", url: (v) => `https://vpic.nhtsa.dot.gov/decoder/Decoder?vin=${v}`, direct: true },
];

/** 2. VĒSTURE — vai auto nav bijis avārijā, izsolē vai ar aizdomīgu pagātni. */
const historyDecoders: VinDecoder[] = [
  { name: "stat.vin", note: "Copart / IAAI arhīvs", url: (v) => `https://stat.vin/cars/${v}`, direct: true },
  { name: "bid.cars", note: "izsoļu arhīvs", url: (v) => `https://www.google.com/search?q=site%3Abid.cars+${v}`, direct: false },
  { name: "bidfax.info", note: "izsoļu foto arhīvs", url: (v) => `https://www.google.com/search?q=site%3Abidfax.info+${v}`, direct: false },
  { name: "AutoAstat", note: "izsoļu vēsture", url: (v) => `https://www.google.com/search?q=site%3Aautoastat.com+${v}`, direct: false },
  { name: "IAAI", note: "aktīvās izsoles", url: (v) => `https://www.iaai.com/Search?Keyword=${v}`, direct: true },
  { name: "Google", note: "precīzs VIN visur", url: (v) => `https://www.google.com/search?q=%22${v}%22`, direct: true },
];

/** WMI prefiksi → marka. Pilns saraksts nav vajadzīgs: nezināmu marku rāda kā "Nezināma marka" ar vispārīgajiem dekoderiem. */
const WMI: Record<string, string> = {
  WBA: "BMW", WBS: "BMW", WBY: "BMW", WBX: "BMW", "5UX": "BMW", "5UM": "BMW", "4US": "BMW", WMW: "MINI", WMZ: "MINI",
  WDB: "Mercedes-Benz", WDD: "Mercedes-Benz", W1K: "Mercedes-Benz", W1N: "Mercedes-Benz", WDC: "Mercedes-Benz", "4JG": "Mercedes-Benz", W1F: "Mercedes-Benz",
  WVW: "Volkswagen", WV1: "Volkswagen", WV2: "Volkswagen", WVG: "Volkswagen",
  WAU: "Audi", WA1: "Audi", WA2: "Audi", TRU: "Audi",
  TMB: "Škoda", VSS: "SEAT", WP0: "Porsche", WP1: "Porsche",
  JTD: "Toyota", JTE: "Toyota", SB1: "Toyota", VNK: "Toyota", JT2: "Toyota", JTH: "Lexus", JT6: "Lexus", JT8: "Lexus",
  KNA: "Kia", KND: "Kia", U5Y: "Kia", "5XY": "Kia",
  KMH: "Hyundai", KM8: "Hyundai", KMJ: "Hyundai", "5NP": "Hyundai",
  YV1: "Volvo", YV4: "Volvo", LVY: "Volvo",
  "5YJ": "Tesla", LRW: "Tesla", XP7: "Tesla",
  WF0: "Ford", WF1: "Ford", "1FA": "Ford", "1FT": "Ford",
  VF3: "Peugeot", VR3: "Peugeot", VF1: "Renault", VF2: "Renault", VN1: "Renault", VF7: "Citroën", VR7: "Citroën",
  W0L: "Opel", W0V: "Opel", JHM: "Honda", SHH: "Honda", JMZ: "Mazda", JM1: "Mazda",
  JN1: "Nissan", SJN: "Nissan", VSK: "Nissan", JF1: "Subaru", JF2: "Subaru",
  JMB: "Mitsubishi", JMA: "Mitsubishi", SAL: "Land Rover", SAJ: "Jaguar",
  ZFA: "Fiat", ZAR: "Alfa Romeo", "1J4": "Jeep", "1C4": "Jeep", ZAC: "Jeep",
  UU1: "Dacia", JSA: "Suzuki", TSM: "Suzuki",
};

const BRAND_DECODERS: Record<string, VinDecoder[]> = {
  BMW: [
    { name: "mdecoder.com", note: "Rūpnīcas komplektācija, opciju kodi", url: (v) => `https://www.mdecoder.com/decode/${v.toLowerCase()}`, direct: true },
    { name: "bimmer.work", note: "BMW / MINI / Rolls-Royce dekoderis", url: () => "https://bimmer.work/", direct: false },
  ],
  "Mercedes-Benz": [
    // vindecoderz: VIN saitē strādā — atveras dekods uzreiz (modelis, gads, dzinējs), bet bez SA opciju saraksta.
    { name: "VinDecoderz", note: "Dekods uzreiz: modelis, gads, dzinējs", url: (v) => `https://www.vindecoderz.com/EN/check-lookup/${v}`, direct: true },
    // kievauto: ?vin= saitē NEDARBOJAS (pārbaudīts dzīvajā pārlūkā 2026-12-17 — lauks paliek tukšs),
    // tāpēc tikai saite uz lapu; pilnie SA kodi ir tur, bet VIN jāievada pašam (vai jānokopē ar pogu lapā).
    { name: "Mercedes datacard", note: "Rūpnīcas datacard, SA kodi — ievadi VIN tur", url: () => "https://vin.kievauto.com.ua/en/mercedes-benz/", direct: false },
  ],
};

export function detectVinBrand(vin: string): VinBrand {
  const make = WMI[vin.slice(0, 3)] ?? null;
  const brand = BRAND_DECODERS[make ?? ""] ?? [];
  return { make: make ?? "Nezināma marka", specDecoders: [...brand, ...genericSpecDecoders], historyDecoders };
}
