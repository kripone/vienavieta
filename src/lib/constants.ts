// Kopīgās vērtības: izmanto datubāze, validācija un saskarne.

export const VEHICLE_CLASSES = ["car", "moto", "camper", "van", "truck"] as const;
export type VehicleClass = (typeof VEHICLE_CLASSES)[number];

export const VEHICLE_CLASS_LABEL: Record<VehicleClass, string> = {
  car: "Vieglie auto",
  moto: "Motocikli",
  camper: "Kemperi",
  van: "Furgoni",
  truck: "Kravas auto",
};

export const BODY_TYPES: Record<VehicleClass, readonly string[]> = {
  car: ["Sedans", "Universāls", "Hečbeks", "Apvidus", "Minivens", "Kupeja", "Kabriolets", "Pikaps", "Mikroautobuss"],
  moto: ["Sporta", "Tūrisma", "Kruīzeris", "Enduro", "Naked", "Skuteris"],
  camper: ["Integrētais", "Daļēji integrētais", "Alkova", "Kemperfurgons", "Treileris"],
  van: ["Kravas furgons", "Pasažieru", "Kombi", "Šasija"],
  truck: ["Vilcējs", "Tents", "Refrižerators", "Pašizgāzējs", "Bortu", "Konteinervedējs"],
};

export const FUELS = ["Benzīns", "Dīzelis", "Hibrīds", "Elektro", "Benzīns/gāze"] as const;
export const GEARBOXES = ["Manuāla", "Automāts"] as const;
export const DRIVES = ["Priekšpiedziņa", "Aizmugures", "Pilnpiedziņa"] as const;
/** Valstu nosaukumi (pirmās reģistrācijas valsts); tulkojumi src/i18n/{en,ru,lt}.ts */
export const COUNTRY_NAMES: Record<string, string> = {
  LT: "Lietuva", LV: "Latvija", EE: "Igaunija", PL: "Polija", DE: "Vācija", NL: "Nīderlande", BE: "Beļģija", FR: "Francija",
  IT: "Itālija", ES: "Spānija", CH: "Šveice", AT: "Austrija", DK: "Dānija", SE: "Zviedrija", NO: "Norvēģija", FI: "Somija",
  GB: "Lielbritānija", IE: "Īrija", LU: "Luksemburga", CZ: "Čehija", US: "ASV", CA: "Kanāda", JP: "Japāna", KR: "Dienvidkoreja",
};
export const COLORS = ["Melna", "Balta", "Pelēka", "Sudraba", "Zila", "Sarkana", "Zaļa", "Brūna", "Cita"] as const;
/** Ilustrāciju krāsa pēc sludinājuma krāsas ("Cita" un tukša: tēmas noklusētā). */
export const COLOR_HEX: Partial<Record<(typeof COLORS)[number], string>> = {
  Melna: "#23262d", Balta: "#f7f8fa", Pelēka: "#7d838f", Sudraba: "#c4c9d1", Zila: "#2f5fa8", Sarkana: "#b8323b", Zaļa: "#2f7a4f", Brūna: "#7a5236",
};

/**
 * Virsbūves noteikšana pēc modeļa nosaukuma (ārējiem sludinājumiem, kur virsbūve nav norādīta).
 * Atslēga: modeļa nosaukuma sākums bez atstarpēm un domuzīmēm, mazajiem burtiem.
 */
export const MODEL_BODY_HINTS: Record<string, readonly string[]> = {
  Apvidus: [
    "x1", "x2", "x3", "x4", "x5", "x6", "x7", "ix", "q2", "q3", "q4", "q5", "q7", "q8", "etron", "xc40", "xc60", "xc70", "xc90", "ex30", "ex90",
    "rav4", "chr", "landcruiser", "highlander", "yariscross", "corollacross", "crv", "hrv", "tiguan", "touareg", "troc", "taigo", "id4", "id5",
    "kodiaq", "karoq", "kamiq", "enyaq", "qashqai", "xtrail", "juke", "ariya", "sportage", "sorento", "niro", "ev6", "tucson", "santafe", "kona", "ioniq5",
    "kuga", "puma", "explorer", "ecosport", "ml", "gle", "glc", "gla", "glb", "gls", "gl", "eqc", "rangerover", "discovery", "defender", "evoque",
    "cx3", "cx30", "cx5", "cx60", "outlander", "asx", "eclipsecross", "pajero", "forester", "outback", "xv", "duster", "3008", "5008", "2008",
    "captur", "kadjar", "austral", "c5aircross", "c3aircross", "mokka", "grandland", "crossland", "macan", "cayenne", "model y", "modely", "xceed",
    "vitara", "sx4", "jimny", "ateca", "arona", "tarraco", "formentor", "compass", "renegade", "cherokee", "wrangler", "x-trail",
  ],
  Minivens: ["touran", "sharan", "galaxy", "smax", "cmax", "zafira", "scenic", "grandscenic", "espace", "berlingo", "partner", "rifter", "caddy", "verso", "alhambra", "picasso", "spacetourer", "bclass", "vito", "multivan", "carens"],
  Pikaps: ["hilux", "ranger", "amarok", "l200", "navara", "dmax", "ram", "f150", "tacoma"],
  Mikroautobuss: ["transporter", "caravelle", "transit", "sprinter", "vclass", "trafic", "vivaro", "expert", "jumpy", "proace", "crafter"],
  Kupeja: ["tt", "rcz", "z4", "mx5", "911", "cayman", "boxster", "supra", "gt86", "brz", "mustang", "camaro", "challenger"],
  Kabriolets: ["eos", "beetlecabrio", "slk", "slc", "sl", "z3", "miata", "spider", "cabrio", "cabriolet", "roadster"],
  // Tālāk: biežākā virsbūve populārajiem modeļiem Latvijas tirgū (ja sludinājumā nav norādīts citādi)
  Hečbeks: [
    "golf", "polo", "up", "id3", "fabia", "citigo", "scala", "rapid", "ibiza", "leon", "mii", "a1", "a3", "1", "118", "116", "120", "i3",
    "yaris", "auris", "aygo", "iq", "prius", "corolla", "jazz", "civic", "fit", "i10", "i20", "i30", "ioniq", "picanto", "rio", "ceed", "venga",
    "micra", "note", "leaf", "almera", "fiesta", "focus", "ka", "kuga2", "astra", "corsa", "adam", "karl", "clio", "megane", "zoe", "twingo",
    "208", "207", "206", "308", "307", "107", "108", "c1", "c2", "c3", "c4", "ds3", "punto", "500", "panda", "tipo", "bravo", "swift", "baleno",
    "alto", "splash", "colt", "spacestar", "mazda2", "2", "3", "mazda3", "sandero", "logan", "mini", "cooper", "one", "smart", "fortwo", "aclass", "a",
    "v40", "c30",
  ],
  Sedans: [
    "passat", "jetta", "arteon", "octavia", "superb", "a4", "a5", "a6", "a7", "a8", "3", "320", "318", "316", "330", "335", "325", "520", "525", "530",
    "535", "540", "730", "740", "750", "5", "7", "cclass", "eclass", "sclass", "c", "e", "s", "c200", "c220", "c180", "e200", "e220", "e250",
    "e300", "e350", "s350", "s500", "cla", "camry", "avensis", "corollasedan", "accord", "elantra", "sonata", "optima", "k5", "mondeo", "fusion",
    "vectra", "laguna", "talisman", "fluence", "407", "508", "c5", "s40", "s60", "s80", "s90", "xf", "xe", "xj", "is", "gs", "es", "ls", "mazda6",
    "6", "legacy", "impreza", "lancer", "galant", "primera", "teana", "maxima", "altima", "model s", "models", "model3", "panamera", "ghibli", "quattroporte",
    "insignia",
  ],
};
/** Modeļa nosaukuma vārdi, kas norāda universāli (Passat Variant, Octavia Combi, A4 Avant …). */
export const WAGON_WORDS = ["variant", "combi", "kombi", "avant", "touring", "universal", "universāls", "estate", "sw", "sportswagon", "tourer", "break", "allroad"] as const;


export const PROPERTY_GROUPS = {
  "Dzīvojamais": ["Dzīvoklis", "Istaba", "Māja", "Vasarnīca", "Lauku īpašums"],
  "Zeme un mežs": ["Zeme", "Mežs"],
  "Komercīpašums": ["Birojs", "Tirdzniecības telpas", "Noliktava", "Ražošanas telpas", "Komercēka"],
  "Garāžas un stāvvietas": ["Garāža", "Stāvvieta"],
} as const;

export const PROPERTY_TYPES = Object.values(PROPERTY_GROUPS).flat();
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** SEO lapu adreses (/ipasumi/<slug>) un daudzskaitļa nosaukumi virsrakstiem. */
export const PROPERTY_SLUG: Record<PropertyType, string> = {
  "Dzīvoklis": "dzivokli", "Istaba": "istabas", "Māja": "majas", "Vasarnīca": "vasarnicas", "Lauku īpašums": "lauku-ipasumi",
  "Zeme": "zeme", "Mežs": "mezi", "Birojs": "biroji", "Tirdzniecības telpas": "tirdzniecibas-telpas", "Noliktava": "noliktavas",
  "Ražošanas telpas": "razosanas-telpas", "Komercēka": "komercekas", "Garāža": "garazas", "Stāvvieta": "stavvietas",
};
export const PROPERTY_PLURAL: Record<PropertyType, string> = {
  "Dzīvoklis": "Dzīvokļi", "Istaba": "Istabas", "Māja": "Mājas", "Vasarnīca": "Vasarnīcas un dārza mājas", "Lauku īpašums": "Lauku īpašumi",
  "Zeme": "Zemes gabali", "Mežs": "Meža īpašumi", "Birojs": "Biroji", "Tirdzniecības telpas": "Tirdzniecības telpas", "Noliktava": "Noliktavas",
  "Ražošanas telpas": "Ražošanas telpas", "Komercēka": "Komercēkas", "Garāža": "Garāžas", "Stāvvieta": "Stāvvietas",
};
/** SEO lapu adreses transportam (citas klases pagaidām tikai meklēšanā). */
export const VEHICLE_SLUG: Partial<Record<VehicleClass, string>> = { car: "auto", moto: "moto" };

/** Kuri lauki attiecas uz katru īpašuma veidu (formā un filtros rāda tikai tos). */
export const PROPERTY_FIELDS: Record<PropertyType, readonly string[]> = {
  "Dzīvoklis": ["rooms", "areaM2", "floor", "floors", "series", "material", "heating", "condition", "builtYear", "amenities"],
  "Istaba": ["areaM2", "floor", "floors", "series", "heating", "amenities"],
  "Māja": ["rooms", "areaM2", "landM2", "floors", "material", "heating", "condition", "builtYear", "amenities"],
  "Vasarnīca": ["rooms", "areaM2", "landM2", "material", "heating", "condition", "builtYear", "amenities"],
  "Lauku īpašums": ["rooms", "areaM2", "landM2", "material", "heating", "condition", "builtYear", "amenities"],
  "Zeme": ["landM2", "purpose"],
  "Mežs": ["landM2"],
  "Birojs": ["areaM2", "floor", "floors", "heating", "condition", "amenities"],
  "Tirdzniecības telpas": ["areaM2", "floor", "heating", "condition", "amenities"],
  "Noliktava": ["areaM2", "landM2", "heating", "condition"],
  "Ražošanas telpas": ["areaM2", "landM2", "heating", "condition"],
  "Komercēka": ["areaM2", "landM2", "floors", "material", "heating", "condition", "builtYear"],
  "Garāža": ["areaM2"],
  "Stāvvieta": [],
};

export const DEALS = ["sell", "rent", "day", "buy"] as const;
export const DEAL_LABEL: Record<(typeof DEALS)[number], string> = {
  sell: "Pārdod",
  rent: "Izīrē",
  day: "Īre uz dienām",
  buy: "Pērk",
};

export const SERIES = ["Lietuviešu", "103. sērija", "104. sērija", "119. sērija", "467. sērija", "602. sērija", "Hruščova laika", "Staļina laika", "Pirmskara", "Mazģimeņu", "Čehu projekts", "Specprojekts", "Jaunais projekts", "Renovēta ēka", "Privātmāja"] as const;
/** Portālu sēriju nosaukumi (ss.com saīsinājumi, city24 teksti) → mūsu `SERIES`. Nezināmu atgriež null. */
export function normalizeSeries(raw?: string | null): (typeof SERIES)[number] | null {
  if (!raw) return null;
  if ((SERIES as readonly string[]).includes(raw)) return raw as (typeof SERIES)[number];
  const k = raw.toLocaleLowerCase("lv").replace(/\s+/g, " ").trim();
  const num = k.match(/^(103|104|119|467|602)\b/);
  if (num) return `${num[1]}. sērija` as (typeof SERIES)[number];
  const rules: [RegExp, (typeof SERIES)[number]][] = [
    [/^(lit|lietuv|lt pr)/, "Lietuviešu"], [/^hru[sš]/, "Hruščova laika"], [/^sta[lļ]/, "Staļina laika"],
    [/^(p\. ?kara|pirmskara|pirms kara)/, "Pirmskara"], [/^(m\. ?ģim|mazģim|mazgim)/, "Mazģimeņu"], [/^(čehu|cehu)/, "Čehu projekts"],
    [/^spec/, "Specprojekts"], [/^jaun/, "Jaunais projekts"], [/^renov/, "Renovēta ēka"], [/^(priv\. ?m|privātm|privatm)/, "Privātmāja"],
  ];
  return rules.find(([re]) => re.test(k))?.[1] ?? null;
}
/** Sērijas filtrā un /serijas grupētas pēc laika (apraksti `src/content/series.ts`). */
export const SERIES_GROUPS = {
  pre: ["Pirmskara"],
  soviet: ["Staļina laika", "Hruščova laika", "103. sērija", "104. sērija", "119. sērija", "467. sērija", "602. sērija", "Lietuviešu", "Čehu projekts", "Mazģimeņu", "Specprojekts"],
  new: ["Jaunais projekts", "Renovēta ēka", "Privātmāja"],
} as const satisfies Record<string, readonly (typeof SERIES)[number][]>;
export const MATERIALS = ["Ķieģeļu", "Paneļu", "Ķieģeļu-paneļu", "Monolīts", "Koka", "Gāzbetona", "Karkasa"] as const;
export const HEATING = ["Centrālā", "Gāzes", "Siltumsūknis", "Malkas", "Granulu", "Elektriskā", "Kombinētā"] as const;
export const CONDITIONS = ["Jauns projekts", "Pēc kapitālā remonta", "Labs", "Apmierinošs", "Nepieciešams remonts", "Nepabeigta būvniecība"] as const;
export const PURPOSES = ["Individuālā apbūve", "Daudzdzīvokļu apbūve", "Lauksaimniecība", "Mežsaimniecība", "Komercapbūve", "Rūpnieciskā apbūve"] as const;
export const AMENITIES = ["Balkons", "Terase", "Lifts", "Stāvvieta", "Mēbelēts", "Dzīvnieki atļauti", "Kamīns", "Pirts", "Signalizācija"] as const;

export const REPORT_REASONS = {
  spam: "Surogātpasts vai reklāma",
  fraud: "Krāpšana vai viltus cena",
  sold: "Jau pārdots vai neaktuāls",
  wrong: "Nepareiza kategorija vai dati",
  dup: "Dublikāts",
  bad: "Aizskarošs saturs",
} as const;

/** Cik dažādu lietotāju sūdzības automātiski paslēpj sludinājumu līdz moderatora pārbaudei. */
export const REPORT_HIDE_THRESHOLD = 3;
/** Cik jaunu sludinājumu viens lietotājs drīkst ievietot diennaktī. */
export const DAILY_LISTING_LIMIT = 5;
export const MAX_PHOTOS = 12;

export const COUNTRIES = ["LV", "LT"] as const;
export type Country = (typeof COUNTRIES)[number];
export const COUNTRY_LABEL: Record<Country, string> = { LV: "Latvija", LT: "Lietuva" };

/** Saglabāto meklēšanu paziņojumu biežums. */
export const NOTIFY_FREQUENCIES = ["hourly", "daily"] as const;
export type NotifyFrequency = (typeof NOTIFY_FREQUENCIES)[number];
export const NOTIFY_FREQUENCY_LABEL: Record<NotifyFrequency, string> = { hourly: "Uzreiz (reizi stundā)", daily: "Reizi dienā" };
/** Cik meklēšanas viens lietotājs drīkst saglabāt. */
export const MAX_SAVED_SEARCHES = 20;
/** Cik e-pastu viena paziņojumu kārta drīkst nosūtīt (Brevo bezmaksas plānā 300 dienā). */
export const MAX_EMAILS_PER_RUN = 100;

/**
 * Ārējie sludinājumi: tikai oficiālās RSS plūsmas (portāls pats tās publicē).
 * Ņemam tikai faktus (marka, gads, cena, platība, vieta) un saiti; bez bildēm un apraksta teksta.
 */
export const SS_FEEDS = [
  { url: "https://www.ss.com/lv/transport/cars/rss/", kind: "vehicle", vehicleClass: "car" },
  { url: "https://www.ss.com/lv/transport/moto-transport/rss/", kind: "vehicle", vehicleClass: "moto" },
  { url: "https://www.ss.com/lv/real-estate/flats/rss/", kind: "property", propertyType: "Dzīvoklis" },
  { url: "https://www.ss.com/lv/real-estate/flats/riga/rss/", kind: "property", propertyType: "Dzīvoklis" },
  { url: "https://www.ss.com/lv/real-estate/homes-summer-residences/rss/", kind: "property", propertyType: "Māja" },
  { url: "https://www.ss.com/lv/real-estate/plots-and-lands/rss/", kind: "property", propertyType: "Zeme" },
] as const;
/**
 * ss.com sarakstu lapas (lietotājs 2026-11-07 apstiprināja jurista atzinumu, sk. CLAUDE.md).
 * Ņemam tikai faktus no sarakstu tabulas un saiti; sludinājuma lapas, bildes un aprakstus neatveram.
 */
export const SS_SECTIONS = [
  { key: "ss2:cars", url: "https://www.ss.com/lv/transport/cars/", kind: "vehicle", vehicleClass: "car" },
  { key: "ss2:moto", url: "https://www.ss.com/lv/transport/moto-transport/motorcycles/", kind: "vehicle", vehicleClass: "moto" },
  // kemperi un dzīvojamās piekabes (ss.com tie ir sadaļā "Kravas automašīnas → Kempingi"; piederumus izlaižam, sk. mapItem)
  { key: "ss2:campers", url: "https://www.ss.com/lv/transport/cargo-cars/campings/", kind: "vehicle", vehicleClass: "camper" },
  { key: "ss2:flats", url: "https://www.ss.com/lv/real-estate/flats/", kind: "property", propertyType: "Dzīvoklis" },
  { key: "ss2:homes", url: "https://www.ss.com/lv/real-estate/homes-summer-residences/", kind: "property", propertyType: "Māja" },
  { key: "ss2:land", url: "https://www.ss.com/lv/real-estate/plots-and-lands/", kind: "property", propertyType: "Zeme" },
  // komercīpašumi, meži, garāžas (2026-11-08). alt = rezerves adreses, ja pirmā nerāda sarakstu
  { key: "ss2:wood", url: "https://www.ss.com/lv/real-estate/wood/all/", alt: ["https://www.ss.com/lv/real-estate/wood/all-regions/", "https://www.ss.com/lv/real-estate/wood/"], kind: "property", propertyType: "Mežs" },
  { key: "ss2:offices", url: "https://www.ss.com/lv/real-estate/offices/all/", alt: ["https://www.ss.com/lv/real-estate/offices/", "https://www.ss.com/lv/real-estate/premises/offices/all/"], kind: "property", propertyType: "Birojs" },
  { key: "ss2:shops", url: "https://www.ss.com/lv/real-estate/premises/shops/all/", alt: ["https://www.ss.com/lv/real-estate/premises/shops/"], kind: "property", propertyType: "Tirdzniecības telpas" },
  { key: "ss2:storage", url: "https://www.ss.com/lv/real-estate/premises/storehouses-and-storages/all/", alt: ["https://www.ss.com/lv/real-estate/premises/storehouses-and-storages/"], kind: "property", propertyType: "Noliktava" },
  { key: "ss2:garages", url: "https://www.ss.com/lv/real-estate/premises/garages/all/", alt: ["https://www.ss.com/lv/real-estate/premises/garages/"], kind: "property", propertyType: "Garāža" },
] as const;
/** Pauze starp pieprasījumiem uz ss.com (ms) un ātrās kārtas lapu skaits katrā sadaļā. */
export const SS_REQUEST_DELAY_MS = 2000;
export const SS_QUICK_PAGES = 3;
/** Cik bieži ātrā kārta (jaunie sludinājumi) un pilnā kārta (visas lapas, izdzēsto paslēpšana). */
export const SS_QUICK_EVERY_MIN = 15;
export const SS_FULL_EVERY_HOURS = 24;
/** Ārējie sludinājumi tiek paslēpti, ja nav redzēti tik dienas (drošībai, ja pilnā kārta ilgi neizdodas). */
export const EXTERNAL_TTL_DAYS = 7;
/**
 * autoplius.lt ievākšana (lietotājs 2026-11-11, sk. CLAUDE.md; imports src/lib/importers/autoplius-pages.ts).
 * Lapas atver ar reālu pārlūku (Playwright), jo parasto HTTP bloķē Cloudflare.
 *
 * LAPOŠANAS GRIESTI: portāls apgriež lapošanu pie 200. lapas (pārbaudīts 2026-11-15: lapas 202/220/250
 * atdod to pašu 200. lapu), tātad caur vienu sarakstu aizsniedzami tikai ~4000 jaunākie sludinājumi.
 * Vieglajiem auto (kopā 47 233) tāpēc ejam PA GADU JOSLĀM (make_date_from/to parametri) — katra josla
 * ir zem griestiem (apjomi nomērīti 2026-11-15; lielākā 3213). Motocikli (4678) divās joslās.
 * Lietuviešu valodas (autoplius.lt) plūsmas izmestas: tā ir tā pati datubāze ar tiem pašiem sludinājumu ID
 * (abi auto saraksti rāda 47 233), LT kārta bija tīra dublēšanās. Izdzēstos paslēpj pēc EXTERNAL_TTL_DAYS.
 */
export const AUTOPLIUS_DELAY_MS = 2000;

export const AP_CARS_URL = "https://lv.autoplius.lt/sludinajumi/lietotas-automasinas";

/** autoplius.lt filtra „Defekti” vērtības (has_damaged_id[ID]=ID) → mūsu apzīmējums (listings.defects).
 *  „Nesists” (10924) nav bojājums. 2026-12-04: ~2 350 bojāti no ~49 000 (Sists 1 393, Dzinēja defekts 436…). */
export const AP_DEFECTS = [
  { id: 10925, label: "Sists" },
  { id: 18968, label: "Dzinēja defekts" },
  { id: 18969, label: "Ātrumkārbas defekts" },
  { id: 18970, label: "Ar defektiem" },
  { id: 19062, label: "Krusas bojājumi" },
  { id: 18966, label: "Pēc plūdiem" },
  { id: 18967, label: "Pēc degšanas" },
] as const;
/** bojājumu saraksti tiek ievākti reizi tik stundās (crawl_state "autoplius:defects") */
export const AP_DEFECTS_EVERY_HOURS = 24;
const AP_MOTO_URL = "https://lv.autoplius.lt/sludinajumi/motocikli-motociklistu-apgerbs/motocikli";
const AP_CAMPER_URL = "https://lv.autoplius.lt/sludinajumi/autobusi-mikroautobusi-turistu-majinas/turistu-automasinas-kemperi";

/** autoplius.lt kārtošana „jaunākie pirmie” */
const AP_SORT_NEWEST = "order_by=3&order_direction=DESC";

const apYearQs = (from: number | null, to: number | null) =>
  [from ? `make_date_from=${from}` : "", to ? `make_date_to=${to}` : ""].filter(Boolean).join("&");

const apTarget = (key: string, base: string, vc: "car" | "moto" | "camper", from: number | null = null, to: number | null = null) => ({
  key,
  // jaunākie pirmie: kopš 2026-12-15 noklusējuma secībā pirmie ir „Atjaunots”/izceltie, ātrā kārta jaunos neredzēja
  url: `${base}?${[apYearQs(from, to), AP_SORT_NEWEST].filter(Boolean).join("&")}`,
  vc,
  quickPages: 2,
  maxPages: 250,
  quickEveryMin: 30,
  fullEveryHours: 24,
});

/** autoplius.lt vieglie auto pa gadu joslām (2026-11-15 mērījumi: 2024+ → 2951, 2023 → 2142, … 2016 → 3213). */
export const AUTOPLIUS_CAR_BANDS = [
  apTarget("autoplius:cars-2024plus", AP_CARS_URL, "car", 2024, null),
  apTarget("autoplius:cars-2023", AP_CARS_URL, "car", 2023, 2023),
  apTarget("autoplius:cars-2022", AP_CARS_URL, "car", 2022, 2022),
  apTarget("autoplius:cars-2021", AP_CARS_URL, "car", 2021, 2021),
  apTarget("autoplius:cars-2020", AP_CARS_URL, "car", 2020, 2020),
  apTarget("autoplius:cars-2019", AP_CARS_URL, "car", 2019, 2019),
  apTarget("autoplius:cars-2018", AP_CARS_URL, "car", 2018, 2018),
  apTarget("autoplius:cars-2017", AP_CARS_URL, "car", 2017, 2017),
  apTarget("autoplius:cars-2016", AP_CARS_URL, "car", 2016, 2016),
  apTarget("autoplius:cars-2015", AP_CARS_URL, "car", 2015, 2015),
  apTarget("autoplius:cars-2014", AP_CARS_URL, "car", 2014, 2014),
  apTarget("autoplius:cars-2013", AP_CARS_URL, "car", 2013, 2013),
  apTarget("autoplius:cars-2012", AP_CARS_URL, "car", 2012, 2012),
  apTarget("autoplius:cars-2011", AP_CARS_URL, "car", 2011, 2011),
  apTarget("autoplius:cars-2010", AP_CARS_URL, "car", 2010, 2010),
  apTarget("autoplius:cars-2008-2009", AP_CARS_URL, "car", 2008, 2009),
  apTarget("autoplius:cars-2005-2007", AP_CARS_URL, "car", 2005, 2007),
  apTarget("autoplius:cars-2000-2004", AP_CARS_URL, "car", 2000, 2004),
  apTarget("autoplius:cars-1990-1999", AP_CARS_URL, "car", 1990, 1999),
  apTarget("autoplius:cars-1989minus", AP_CARS_URL, "car", null, 1989),
];
/** autoplius.lt motocikli (4678 kopā): 2010-2026 → 3410, līdz 2009 → 1268 (2026-11-15 mērījumi). */
export const AUTOPLIUS_MOTO_BANDS = [
  apTarget("autoplius:moto-2010plus", AP_MOTO_URL, "moto", 2010, null),
  apTarget("autoplius:moto-2009minus", AP_MOTO_URL, "moto", null, 2009),
];
/** autoplius.lt kemperi (541 kopā — ietilpst zem lapošanas griestiem, joslas nevajag). */
export const AUTOPLIUS_CAMPER = apTarget("autoplius:campers", AP_CAMPER_URL, "camper");
/** Avotu nosaukumi kartītēs. */
export const SOURCE_LABEL: Record<string, string> = {
  own: "VienāVietā", "ss.com": "ss.com", "mm.lv": "mm.lv", "city24.lv": "city24.lv",
  "auto24.lv": "auto24.lv", "autoplius.lt": "autoplius.lt", "aruodas.lt": "aruodas.lt", "zip.lv": "zip.lv", "pp.lv": "pp.lv",
  "finder.porsche.com": "Porsche Finder",
  "bravo-auto.lv": "Bravo Auto",
  "veho.lv": "Veho",
  "mollerauto.lv": "Moller Auto",
  "toyota.lv": "Toyota Approved",
  "lexus.lv": "Lexus Select",
  "cars.bmwwess.lv": "Wess Select",
};

/** bravo-auto.lv (Inchcape mazlietoto auto zīmols): servera renderētas kartītes ar data-* atributiem,
 * bez bot aizsardzības — var ievākt serverī (bez pārlūka), tāpat kā zip.lv/pp.lv. */
export const BRAVO = { key: "bravo:cars", url: "https://bravo-auto.lv/auto", quickEveryMin: 30, fullEveryHours: 24 } as const;

/** veho.lv (Mercedes-Benz oficiālais dīleris): atklāts JSON API bez bot aizsardzības — servera plūsma. */
export const VEHO = { key: "veho:cars", url: "https://veho.lv/api/vehicle-search/", quickEveryMin: 30, fullEveryHours: 24 } as const;

/** mollerauto.lv (Audi/VW/Škoda dīleris): Magento servera renderētas kartītes, bez bot aizsardzības — servera plūsma. */
export const MOLLER = { key: "moller:cars", url: "https://mollerauto.lv/lv/used-cars.html", quickEveryMin: 30, fullEveryHours: 24 } as const;

/** toyota.lv / lexus.lv (Amserv, Lexus Riga): Toyota Europe atklātais used-car JSON API, bez bot aizsardzības — servera plūsma. */
export const TOYOTA = { key: "toyota:cars", quickEveryMin: 30, fullEveryHours: 24 } as const;

/** cars.bmwwess.lv (Wess Select mazlietoto auto katalogs): WooCommerce servera HTML — servera plūsma. */
export const WESS = { key: "wess:cars", url: "https://cars.bmwwess.lv/", quickEveryMin: 30, fullEveryHours: 24 } as const;

/** Porsche Finder (Porsche Center Riga Airport lietotie auto): oficiālā dīlera meklētājs, aiz Vercel
 * bot aizsardzības — lapas atver ar reālu pārlūku (Playwright), tāpēc crawleris skrien lokāli
 * (stundu uzdevums), nevis serverī. Dati nāk no JSON-LD (schema.org Car) — pilni un strukturēti. */
export const PORSCHE = { key: "porsche:used", url: "https://finder.porsche.com/lv/lv-LV/search?condition=used&dealership=15000002587", delayMs: 2500, quickPages: 2, maxPages: 10, quickEveryMin: 30, fullEveryHours: 24 } as const;

/** Cenas novērtējums pret līdzīgiem: zem GOOD — "Laba cena", virs HIGH — "Virs tirgus"; vajag vismaz MIN līdzīgus. */
/** PLACE_MIN: īpašumu salīdzina ar to pašu vietu (apkaimi/pilsētu/pagastu), ja tur ir vismaz tik citu sludinājumu; citādi ar reģionu. */
/** Jauna komplektācija (src/lib/trims.ts) kļūst aktīva, kad redzēta tik dažādos sludinājumos. */
export const TRIM_AUTO_MIN = 5;
/** Cenu kritums virs šīs daļas (50%) ir aizdomīgs (bieži 10× drukas kļūda: 129 000 → 12 900): netiek rādīts topos, kārtošanā un kartītēs. */
export const DROP_MAX = 0.5;
/** Mazākā cenu izmaiņa, ko rāda kritumos/kāpumos (zem 1 % – noapaļošana, „−1 €”, „−0 %”). */
export const CHANGE_MIN = 0.01;
/** Cenu izmaiņu lapā kartītes vienā lapā. */
export const CHANGES_PER_PAGE = 60;
/** Lētāko/dārgāko vietu topos (€/m²) vietai vajag vismaz tik sludinājumu, lai 5–7 objekti nekļūtu par „dārgāko”. */
export const TOP_PLACE_MIN = 20;
/** Komerctelpu SEO lapu blokā „Tirgus šobrīd” – sadalījums pēc platības (m²; null = bez augšējās robežas). */
export const AREA_BANDS: [number, number | null][] = [[0, 100], [100, 300], [300, 1000], [1000, null]];
export const AREA_BAND_TYPES = ["Birojs", "Tirdzniecības telpas", "Noliktava", "Ražošanas telpas", "Komercēka"] as const;
/** Cenas spriedums: robežas, minimālais salīdzināmo skaits (MIN), neticamas attiecības (RATIO_MIN/MAX – drīzāk kļūda datos, spriedumu nerādām),
 *  minimālā platība €/m² aprēķinam (AREA_MIN m² ēkām, LAND_MIN m² zemei – „1 m²” ir trūkstoša platība, nevis fakts). */
export const PRICE_EVAL = { GOOD: 0.88, HIGH: 1.15, MIN: 8, YEARS: 2, PLACE_MIN: 12, RATIO_MIN_VEHICLE: 0.35, RATIO_MIN: 0.3, RATIO_MAX: 4, AREA_MIN: 10, LAND_MIN: 50 } as const;
/** Cik sludinājumus var salīdzināt vienlaikus. */
export const MAX_COMPARE = 4;

/** ss.com transporta sludinājumu lapas pilsētai: cik minūtē un pauze starp pieprasījumiem. */
export const SS_DETAIL_PER_MIN = 24;
export const SS_DETAIL_DELAY_MS = 2000;
/** Lapas, kas atvērtas pirms šī laika, atver vēlreiz (tad vēl nenolasījām ātrumkārbu, krāsu un aprīkojumu). */
export const SS_DETAILS_V2_AT = new Date("2026-11-07T21:45:00Z");
/** ss.com īpašumiem bez adreses sludinājuma lapu atveram vēlreiz, lai nolasītu „Iela”/„Ciems” (lietotājs atļāva 2026-12-04). */
export const SS_PROP_ADDR_AT = new Date("2026-12-04T10:00:00Z");
/** ss.com bilžu adreses (galerija, līdz SS_PHOTOS_MAX) no sludinājuma lapas (lietotājs 2026-12-04): agrāk atvērtos atveram vēlreiz. */
export const SS_PHOTOS_AT = new Date("2026-12-04T16:30:00Z");
export const SS_PHOTOS_MAX = 20;
/** ss.com „Cits” (bez vietas): ielu no sludinājuma lapas sāka ņemt šajā brīdī – agrāk atvērtos bez vietas atver vēlreiz. */
export const SS_LOOSE_ADDR_AT = new Date("2026-12-04T17:30:00Z");
/**
 * ss.com īpašuma kartes saites koordinātas (lietotājs atļāva 2026-12-04): tikai ar tālummaiņu ≥ SS_COORDS_MIN_ZOOM
 * (18 – māja, 16 – iela, 13 – ciems); agrāk atvērtos īpašumus atver vēlreiz.
 */
export const SS_COORDS_AT = new Date("2026-12-04T22:00:00Z");
/** Fakti no pārdevēja apraksta (seller-facts.ts, lietotājs 2026-12-08): agrāk atvērtās ss.com un autoplius lapas atver vēlreiz. */
/** Agrāk atvērto sludinājumu lapu atkārtota atvēršana (fakti u.c.): porcija un pauze starp porcijām – lai fona darbs nebremzē vietni. */
/** „Cik ātri pārdodas” (src/lib/sell-speed.ts): ss.com sludinājumi, kas parādījušies pēc FROM (pirmās ievākšanas
 *  sludinājumu īstais sākums nav zināms); vajag ≥MIN_N sludinājumu, no tiem ≥MIN_REMOVED noņemtu. */
export const SELL_SPEED = { FROM: new Date("2026-11-12T00:00:00Z"), MIN_N: 40, MIN_REMOVED: 20 };
/**
 * Partneru saites (lietotājs 2026-12-11, ienākumi bez banneriem). Adreses no vides mainīgajiem, jo partneru ID
 * izsniedz pēc reģistrācijas programmā: CAR_HISTORY_URL (piem. carVertical/autoDNA, „{vin}” aizvieto ar VIN, ja zināms),
 * LEASING_PARTNER_URL, MORTGAGE_PARTNER_URL („{price}” → cena). Bez mainīgā: auto vēsturei – carVertical bez partnera ID,
 * līzinga/hipotēkas poga netiek rādīta. Saitēm rel="sponsored".
 */
export const PARTNER_DEFAULTS = { carHistory: "https://www.carvertical.com/lv" };
export function partnerUrl(tpl: string | undefined, vars: Record<string, string | number | null | undefined>): string | null {
  if (!tpl) return null;
  let u = tpl;
  for (const [k, v] of Object.entries(vars)) u = u.replace(`{${k}}`, v == null ? "" : encodeURIComponent(String(v)));
  u = u.replace(/\{\w+\}/g, "");
  try {
    const url = new URL(u);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (!url.searchParams.has("utm_source")) url.searchParams.set("utm_source", "vienavieta");
    return url.toString();
  } catch { return null; }
}
/** „Līdzīgs auto lētāk” paziņojumi (notify.ts 3. daļa): jauns ≤NEW_HOURS, vismaz CHEAPER lētāks, bet ne lētāks par
 *  MIN_RATIO no favorīta cenas (aizdomīgi lēti = bojāts/daļām), tā pati degviela un kārba (ja zināmas), nobraukums ≤ KM_RATIO×,
 *  ne vairāk kā MAX_PER_USER kārtā. */
export const SIMILAR = { NEW_HOURS: 26, CHEAPER: 0.08, MIN_RATIO: 0.65, KM_RATIO: 1.2, MAX_PER_USER: 3 };
export const DETAIL_RECHECK_BATCH = 10;
/** dienā lēni, naktī (Rīgas laikā 1–7) – ātrāk, kad apmeklētāju maz */
export function detailRecheckPauseMs(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Riga" }).format(now));
  return h >= 1 && h < 7 ? 30_000 : 3 * 60_000;
}
export const SELLER_FACTS_AT = new Date("2026-12-08T22:00:00Z");
/** autoplius detaļu lapas, kas atvērtas pirms šī brīža, atver vēlreiz – publiskie tehniskie dati (lietotājs 2026-12-18) */
export const AP_TECH_AT = new Date("2026-12-18T08:30:00Z"); // 2026-12-18: arī krāsas (vīriešu dzimte → bija „Cita”)
export const SS_COORDS_MIN_ZOOM = 15;

/** Salonu sludinājumu plūsmas (src/lib/importers/dealer-feed.ts). */
export const DEALER_FEED = { MAX_FEEDS_PER_USER: 3, MAX_ITEMS: 1000, MAX_BYTES: 15_000_000, MAX_PHOTOS: 20, EVERY_HOURS: 6 } as const;

/**
 * Līzinga un hipotēkas kalkulators sludinājuma lapā (src/components/finance-calc.tsx). Tikai aptuvens piemērs.
 * Likmes ir noklusējums, ko lietotājs var mainīt. EURIBOR_6M atjauno ik pa laikam (2026-11-09: 3,001%).
 */
export const FINANCE = {
  EURIBOR_6M: 3.0,
  lease: { downPct: 20, months: 60, ratePct: 6.9, balloonPct: 0, minPrice: 1500, termOptions: [12, 24, 36, 48, 60, 72, 84] },
  mortgage: { downPct: 15, years: 30, marginPct: 2.5, minPrice: 10000, termOptions: [5, 10, 15, 20, 25, 30] },
} as const;

/**
 * Portāli, kuru partneru plūsmu administrators var pievienot /importi (dealer_feeds.source).
 * Tādiem sludinājumiem rādām tikai faktus, vienu sīktēlu ar avota norādi un saiti uz oriģinālu ar UTM.
 */
export const PARTNER_SOURCES = ["city24.lv", "auto24.lv", "autoplius.lt"] as const;
export type PartnerSource = (typeof PARTNER_SOURCES)[number];
export const PARTNER_UTM = "utm_source=vienavieta.lv&utm_medium=referral&utm_campaign=partner_feed";

/**
 * City24 formāta JSON (src/lib/importers/city24-format.ts).
 * IMG_FMT aizstāj "{fmt:em}" bildes adresē (14 ≈ sīktēls, ~20 KB). LISTING_URL lieto, ja plūsmā nav "url"
 * (formāts jāpārbauda ar City24: {id} = friendly_id).
 */
export const CITY24 = { IMG_FMT: "14", LISTING_URL: "https://www.city24.lv/real-estate/{id}" } as const;

/**
 * city24.lv sarakstu sadaļas (lietotājs 2026-11-11, sk. CLAUDE.md; imports src/lib/importers/city24-pages.ts).
 * Lapas atver ar reālu pārlūku (Playwright), jo parasto HTTP bloķē Cloudflare. typeSlug ir sludinājuma
 * adreses tips, pēc kura atšķiram sadaļas kartītes no karuseļiem citām sadaļām tajā pašā lapā.
 */
export const CITY24_SECTIONS = [
  { key: "city24:flats-sale", url: "https://www.city24.lv/real-estate-search/apartments-for-sale", typeSlug: "apartments-for-sale", propertyType: "Dzīvoklis", deal: "sell" },
  { key: "city24:flats-rent", url: "https://www.city24.lv/real-estate-search/apartments-for-rent", typeSlug: "apartments-for-rent", propertyType: "Dzīvoklis", deal: "rent" },
  { key: "city24:houses-sale", url: "https://www.city24.lv/real-estate-search/houses-for-sale", typeSlug: "houses-for-sale", propertyType: "Māja", deal: "sell" },
  { key: "city24:houses-rent", url: "https://www.city24.lv/real-estate-search/houses-for-rent", typeSlug: "houses-for-rent", propertyType: "Māja", deal: "rent" },
  { key: "city24:land-sale", url: "https://www.city24.lv/real-estate-search/land-lots-for-sale", typeSlug: "land-lots-for-sale", propertyType: "Zeme", deal: "sell" },
] as const;
/** Pauze starp lapām, ātrās kārtas lapu skaits, pilnās kārtas maksimums un biežums (sk. AUTOPLIUS). */
export const CITY24_CRAWL = { delayMs: 3000, quickPages: 2, maxPages: 30, quickEveryMin: 30, fullEveryHours: 24 } as const;

/**
 * zip.lv kategorijas (imports src/lib/importers/zip-pages.ts caur portāla publisko JSON API — Cloudflare nav,
 * tāpēc var darboties arī serverī). catId no kategorijas lapas _listingData. Avota enum: "zip.lv".
 */
export const ZIP_SECTIONS: readonly {
  key: string;
  catId: number;
  kind: "vehicle" | "property";
  vehicleClass?: VehicleClass;
  propertyType?: PropertyType;
  deal?: "sell" | "rent";
}[] = [
  { key: "zip:cars", catId: 69, kind: "vehicle", vehicleClass: "car" },
  { key: "zip:trucks", catId: 131, kind: "vehicle", vehicleClass: "truck" },
  { key: "zip:flats-sale", catId: 63, kind: "property", propertyType: "Dzīvoklis", deal: "sell" },
  { key: "zip:flats-rent", catId: 138, kind: "property", propertyType: "Dzīvoklis", deal: "rent" },
  { key: "zip:houses-sale", catId: 65, kind: "property", propertyType: "Māja", deal: "sell" },
  { key: "zip:land-sale", catId: 68, kind: "property", propertyType: "Zeme", deal: "sell" },
];
/** zip.lv sludinājuma `type_id` → darījums (kategorijās sajaukti; 2 un 6 ir pirkšanas/īres pieprasījumi — neņemam). */
export const ZIP_DEAL_TYPES: Readonly<Record<number, "sell" | "rent">> = { 1: "sell", 5: "rent" };
/** Pauze starp API pieprasījumiem, ātrās kārtas lapu skaits, pilnās kārtas maksimums un biežums. */
export const ZIP_CRAWL = { delayMs: 1000, quickPages: 1, maxPages: 40, quickEveryMin: 30, fullEveryHours: 24 } as const;

/**
 * pp.lv kategorijas (imports src/lib/importers/pp-pages.ts caur publisko JSON API apipub.pp.lv — Cloudflare nav).
 * catId no /categories/tree. API neatbalsta lapošanu: lasām 20 jaunākos pa kategorijai, vecākus
 * paslēpj EXTERNAL_TTL_DAYS noteikums. Darījuma veids (pārdod/īrē) nāk no katra sludinājuma action.
 * Avota enum: "pp.lv".
 */
export const PP_SECTIONS: readonly {
  key: string;
  catId: number;
  kind: "vehicle" | "property";
  vehicleClass?: VehicleClass;
  propertyType?: PropertyType;
}[] = [
  { key: "pp:cars", catId: 2, kind: "vehicle", vehicleClass: "car" },
  { key: "pp:moto", catId: 2114, kind: "vehicle", vehicleClass: "moto" },
  { key: "pp:flats", catId: 3811, kind: "property", propertyType: "Dzīvoklis" },
  { key: "pp:houses", catId: 3813, kind: "property", propertyType: "Māja" },
  { key: "pp:land", catId: 3817, kind: "property", propertyType: "Zeme" },
];
/** Ātrās un pilnās kārtas biežums (API lapu nav — abas kārtas lasa 20 jaunākos). */
export const PP_CRAWL = { delayMs: 1500, quickPages: 3, maxPages: 400, quickEveryMin: 30, fullEveryHours: 24 } as const;

/**
 * Portāla uzturētājs (juridiskās lapas un kājene). null = vēl nav izlemts, lapās rāda "tiks norādīts".
 * Aizpildīt pirms publiskas palaišanas.
 */
export const OPERATOR: { name: string | null; regNo: string | null; address: string | null; email: string | null; since: string } = {
  name: null,
  regNo: null,
  address: null,
  email: "info@vienavieta.lv",
  since: "2026-11-08",
};

/** Uzņēmumu pārdevēju veidi (salons, aģentūra): imports, uzņēmuma nosaukums, filtrs "Saloni un aģentūras". */
export const BUSINESS_SELLERS = ["dealer", "agency"] as const;
export const isBusiness = (t: string | null | undefined) => t === "dealer" || t === "agency";

/** Reģionu grupas meklēšanā (loc=g:…): "Rīgas rajons" kā ss.com – Pierīgas novadi. */
export const REGION_GROUPS_LOC: Record<string, string[]> = {
  "g:pieriga": ["Ādažu novads", "Ķekavas novads", "Mārupes novads", "Olaines novads", "Ropažu novads", "Salaspils novads", "Saulkrastu novads", "Siguldas novads"],
};
export const REGION_GROUP_LABEL: Record<string, string> = { "g:pieriga": "Rīgas rajons (Pierīga)" };

/** Favorīta statuss lietotāja piezīmēs (favorites.stage). */
export const FAVORITE_STAGES = ["new", "called", "viewing", "seen", "deal", "rejected"] as const;
export const FAVORITE_STAGE_LABEL: Record<(typeof FAVORITE_STAGES)[number], string> = {
  new: "Vēl neesmu sazinājies",
  called: "Sazinājos",
  viewing: "Sarunāta apskate",
  seen: "Apskatīju",
  deal: "Vienojamies par cenu",
  rejected: "Atmetu",
};
export const FAVORITE_NOTE_MAX = 1000;
export const SHARE_COMMENT_MAX = 500;

/** Cenu kartes krāsu skala (/cenu-karte): viens tonis, gaišs = lēti, tumšs = dārgi. */
export const PRICE_RAMP = ["#cfe1f2", "#93c0e0", "#4e97cc", "#1f6bb0", "#0b3a75"] as const;

/** SEO lapas „auto līdz N €” (/auto/lidz-5000, /auto/bmw/lidz-5000). */
export const SEO_PRICE_STEPS = [1000, 2000, 3000, 5000, 7000, 10000, 15000, 20000, 30000] as const;
/** SEO lapas pēc istabu skaita (/ipasumi/dzivokli/riga/3-istabu); pēdējais nozīmē „un vairāk”. */
export const SEO_ROOMS = [1, 2, 3, 4, 5] as const;
/** Cik sludinājumu vajag, lai kombinētā SEO lapa (marka + filtrs, apkaime u.c.) nonāktu sitemap. */
export const SEO_COMBO_MIN = 10;
/** SEO lapa tiek indeksēta un iekļauta sitemap tikai ar vismaz tik sludinājumiem (plānas lapas Google neindeksē un tās velk vietni uz leju). */
export const SEO_INDEX_MIN = 8;
/**
 * Filtra lapa (marka + degviela, modelis + degviela, reģions + istabas u.c.), kurā ir ≥ tik daļa no vecāklapas sludinājumiem,
 * ir praktiski tā pati lapa: canonical uz vecāklapu un sitemap to neiekļauj (GSC 2026-11-28: tūkstošiem „atklāta, nav indeksēta”).
 */
export const SEO_FACET_SAME = 0.9;
/** Kopsavilkuma frāzes visu auto lapām pēc degvielas un virsbūves (/auto/dizelis, /auto/universals). */
export const SEO_FUEL_ROOT: Record<string, string> = {
  "Benzīns": "Benzīna auto", "Dīzelis": "Dīzeļa auto", "Hibrīds": "Hibrīdauto", "Elektro": "Elektroauto", "Benzīns/gāze": "Auto ar gāzes iekārtu",
};
export const SEO_BODY_ROOT: Record<string, string> = {
  "Sedans": "Sedani", "Universāls": "Universāļi", "Hečbeks": "Hečbeki", "Apvidus": "Apvidus auto", "Minivens": "Minivēni",
  "Kupeja": "Kupejas", "Kabriolets": "Kabrioleti", "Pikaps": "Pikapi", "Mikroautobuss": "Mikroautobusi",
};

/** IndexNow ikdienas kārta: cik adreses dienā (protokola limits vienā pieprasījumā 10 000) un pēc cik dienām sūtīt atkārtoti. */
export const INDEXNOW_DAILY_MAX = 10_000;
export const INDEXNOW_RESEND_DAYS = 30;

/** Rezultātu skats datorā: režģis vai saraksts (sīkdatne, `src/components/view-toggle.tsx`). */
export type ListView = "grid" | "list";
export const VIEW_COOKIE = "lv_view";
/** Telefona skats (lietotājs 2026-12-10): „grid” = režģis 2 kolonnās (noklusējums), „big” = lielās kartītes vienā kolonnā */
export const VIEW_COOKIE_M = "lv_view_m";
export type MobileView = "big" | "grid";

/** Sākumlapas rinda „Ko meklē?”: atslēga (`homeCategoryCounts`), nosaukums, saite. Rāda, ja ≥ HOME_CAT_MIN sludinājumu. */
export const HOME_CATEGORIES = [
  { key: "car", label: "Vieglie auto", href: "/auto", group: "vehicle" },
  { key: "moto", label: "Motocikli", href: "/moto", group: "vehicle" },
  { key: "camper", label: "Kemperi", href: "/?cat=vehicle&vc=camper", group: "vehicle" },
  { key: "van", label: "Furgoni", href: "/?cat=vehicle&vc=van", group: "vehicle" },
  { key: "truck", label: "Kravas auto", href: "/?cat=vehicle&vc=truck", group: "vehicle" },
  { key: "flat", label: "Dzīvokļi", href: "/ipasumi/dzivokli", group: "property" },
  { key: "flat-rent", label: "Dzīvokļu īre", href: "/ipasumi/dzivokli-ire", group: "property" },
  { key: "house", label: "Mājas", href: "/ipasumi/majas", group: "property" },
  { key: "land", label: "Zeme", href: "/ipasumi/zeme", group: "property" },
  { key: "forest", label: "Meži", href: "/ipasumi/mezi", group: "property" },
  { key: "office", label: "Biroji", href: "/?cat=property&ptype=Birojs", group: "property" },
] as const;
export const HOME_CAT_MIN = 20;

/** Lapas, ko serveris pēc starta ielādē pats, lai sasildītu kešus (`src/instrumentation.ts`, izslēdz ar WARMUP=off). */
/** Kartes pirmās reizes padoma piemēra zona: Rīgas centrs (aptuveni Centra apkaime, bez Vecrīgas), [lat, lon]. */
export const MAP_EXAMPLE_ZONE: [number, number][] = [[56.949, 24.114], [56.9575, 24.106], [56.9655, 24.118], [56.964, 24.142], [56.9545, 24.149], [56.9455, 24.133]];
export const mapZoneParam = (pts: [number, number][]) => pts.map(([a, b]) => `${a},${b}`).join(";");

export const WARMUP_PATHS = [
  `/api/search/count?zone=${encodeURIComponent(mapZoneParam(MAP_EXAMPLE_ZONE))}`,
  "/", "/auto", "/moto", "/ipasumi", "/ipasumi/dzivokli", "/ipasumi/dzivokli/riga", "/ipasumi/dzivokli-ire", "/ipasumi/dzivokli-ire/riga",
  "/ipasumi/majas", "/ipasumi/zeme", "/ipasumi/dzivokli/jurmala", "/auto/lidz-5000", "/en", "/ru", "/lt",
  "/auto/lidz-20000", "/en/auto", "/ru/auto", "/ru/auto/lidz-20000", "/lt/auto",
  "/cenu-kritumi", "/cenu-kritumi?tab=kritumi", "/cenu-kritumi?tab=kapumi",
  // populārākās markas un modeļi (pēc sludinājumu skaita)
  "/auto/bmw", "/auto/audi", "/auto/volkswagen", "/auto/mercedes-benz", "/auto/volvo", "/auto/toyota", "/auto/skoda",
  "/auto/bmw/5-serija", "/auto/bmw/3-serija", "/auto/audi/a6", "/auto/volkswagen/passat", "/auto/volkswagen/golf",
];

/** „Aizpildi ar AI” sludinājuma formā: cik reizes stundā viens lietotājs (`/api/listing-assist`). */
export const LISTING_ASSIST_PER_HOUR = 15;

/**
 * VIN pārbaude (`/vin-parbaude`, `src/lib/vin-check.ts`): mūsu sludinājumu vēsture + Google meklēšana caur Gemini
 * („Google Search grounding”; izsoļu lapas pašas neatveram un robotu pārbaudes neapejam). Izslēdz ar `VIN_CHECK=off`.
 */
export const VIN_CHECK = {
  CACHE_DAYS: 30,
  /** pārbaudes vienam IP diennaktī */
  PER_IP_DAY: 3,
  /** jaunas (ne kešotas) pārbaudes visai vietnei diennaktī */
  DAILY_MAX: 100,
} as const;

/** LVĢMC plūdu riska informācijas sistēma (PRIS, pris.lvgmc.lv), 3. cikla kartes 2026–2031 (lietotājs 2026-12-18).
 *  ArcGIS MapServer „identify” pēc punkta rastra slānim „Ūdens dziļums”; pikseļa vērtība 1–5 = DEPTHS[n-1].
 *  Licence: CC BY-NC 4.0 (Geolatvija) – avots jānorāda; ja LVĢMC lūgs, noņemam (izslēdz ar FLOOD=off). */
export const FLOOD = {
  BASE: "https://geodata.lvgmc.lv/server/rest/services/PRIS_Slani/",
  SCENARIOS: [
    { key: "spring:10", kind: "spring", p: 10, svc: "3_cikla_pavasara_ar_10_proc_varbūtību", layer: 14 },
    { key: "spring:1", kind: "spring", p: 1, svc: "3__cikla_pavasara_pali_ar_1__varbūtību", layer: 13 },
    { key: "spring:0.5", kind: "spring", p: 0.5, svc: "3__cikla_pavasara_pali_ar_0_5_proc_varbutibu", layer: 13 },
    { key: "sea:10", kind: "sea", p: 10, svc: "3__cikla_vejuzpludi_ar_10_proc_varbutibu", layer: 11 },
    { key: "sea:1", kind: "sea", p: 1, svc: "3__cikla_vejuzpludi_ar_1_proc_varbutibu", layer: 12 },
    { key: "sea:0.5", kind: "sea", p: 0.5, svc: "3__cikla_vejuzpludi_ar_0_5_proc_varbutibu", layer: 12 },
  ],
  DEPTHS: ["0–0,5 m", "0,5–1 m", "1–2 m", "2–3 m", "> 3 m"],
  CACHE_DAYS: 90,
  TIMEOUT_MS: 8000,
} as const;

/** LVĢMC stratēģiskās trokšņa kartes (geodata.lvgmc.lv, Atvertie_dati; lietotājs 2026-12-18). ArcGIS „identify”
 *  daudzstūriem; kategorija „Lden6569” = 65–69 dB, „…GreaterThan75” = > 75 dB. Rīgā aglomerācijas karte (visi avoti),
 *  ārpus tās – lielie ceļi, dzelzceļš, lidosta. Licence CC BY-NC 4.0 – avots jānorāda; izslēdz ar NOISE=off. */
export const NOISE = {
  BASE: "https://geodata.lvgmc.lv/server/rest/services/Atvertie_dati/",
  SOURCES: [
    { key: "agglomeration", svc: "noise_aglomeration_LKS", layers: "1,2", label: "Visi avoti (Rīgas aglomerācija)" },
    { key: "roads", svc: "noise_roads_LKS", layers: [...Array.from({ length: 24 }, (_, i) => i + 2), ...Array.from({ length: 24 }, (_, i) => i + 27)].join(","), label: "Lielie autoceļi" },
    { key: "railway", svc: "noise_railrway_LKS", layers: "1,2", label: "Dzelzceļš" },
    { key: "airport", svc: "noise_airport_LKS", layers: "1,2", label: "Lidosta" },
  ],
  /** apraksts pēc Lden apakšējās robežas */
  LEVELS: [
    { min: 70, label: "ļoti skaļi" },
    { min: 65, label: "skaļi" },
    { min: 55, label: "vidēji" },
    { min: 0, label: "salīdzinoši klusi" },
  ],
} as const;


/** Objekti tuvumā (OpenStreetMap, ODbL; lietotājs 2026-12-18). tags = OSM atslēga → vērtības (PBF), filter = Overpass atlase. */
export const POI_KINDS = [
  { key: "school", label: "Skola", filter: 'nwr["amenity"="school"]', tags: { amenity: ["school"] } },
  { key: "kindergarten", label: "Bērnudārzs", filter: 'nwr["amenity"="kindergarten"]', tags: { amenity: ["kindergarten"] } },
  { key: "shop", label: "Pārtikas veikals", filter: 'nwr["shop"~"^(supermarket|convenience)$"]', tags: { shop: ["supermarket", "convenience"] } },
  { key: "pharmacy", label: "Aptieka", filter: 'nwr["amenity"="pharmacy"]', tags: { amenity: ["pharmacy"] } },
  { key: "health", label: "Ārsts / poliklīnika", filter: 'nwr["amenity"~"^(clinic|doctors|hospital)$"]', tags: { amenity: ["clinic", "doctors", "hospital"] } },
  { key: "park", label: "Parks", filter: 'nwr["leisure"="park"]', tags: { leisure: ["park"] } },
  { key: "playground", label: "Rotaļu laukums", filter: 'nwr["leisure"="playground"]', tags: { leisure: ["playground"] } },
] as const;

export const NEARBY = {
  /** meklēšanas rādiuss metros (taisnā līnijā) */
  RADIUS_M: 1500,
  /** cik tuvākos rādīt katrā kategorijā */
  PER_KIND: 2,
  /** kājāmgājēja ātrums m/min un līkuma koeficients (ielas nav taisnas) */
  WALK_M_MIN: 80,
  DETOUR: 1.3,
  /** pieturas: rādiuss un skaits */
  STOP_RADIUS_M: 800,
  STOPS: 4,
  /** tuvākā dzelzceļa stacija līdz šim attālumam (m) */
  RAIL_RADIUS_M: 3000,
  /** Overpass serveri (pirmais, kas atbild); vaicājums katrai kategorijai atsevišķi */
  OVERPASS: ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"],
  POI_REFRESH_DAYS: 7,
  /** galvenais avots: Geofabrik Latvijas izvilkums (~140 MB, atjauno katru dienu); Overpass – tikai rezerve */
  PBF_URL: "https://download.geofabrik.de/europe/latvia-latest.osm.pbf",
} as const;

/** GTFS avoti (CC0). rs – Rīgas Satiksme (data.gov.lv CKAN, jaunākais mēneša fails), atd – starppilsētu un vietējie autobusi, vivi – vilcieni. */
export const GTFS = {
  RS_PACKAGE: "marsrutu-saraksti-rigas-satiksme-sabiedriskajam-transportam",
  ATD_URL: "https://www.atd.lv/sites/default/files/GTFS/gtfs-latvia-lv.zip",
  VIVI_URL: "https://vivi.lv/uploads/GTFS.zip",
  REFRESH_HOURS: 24,
} as const;

/** Transporta veidu nosaukumi (GTFS → atskaite, sludinājums) */
export const TRANSIT_MODE: Record<string, string> = { bus: "Autobuss", trolley: "Trolejbuss", tram: "Tramvajs", rail: "Vilciens", coach: "Starppilsētu autobuss" };

/** BIS ēku energosertifikāti (data.gov.lv, CC0) */
export const ENERGY_CERTS = { PACKAGE: "bis_ygdi8jmgg-bneuijz7wiwq", REFRESH_HOURS: 24 } as const;

/** Kartītes bilžu karuselis: cik citu portālu bilžu rāda kartītē (pēc tam „Skatīt visas”) */
export const CARD_PHOTOS_MAX = 5;

/** Salonu galerijas (src/lib/importers/dealer-photos.ts): katru sludinājuma lapu atveram vienreiz */
export const DEALER_PHOTOS = { sources: ["mollerauto.lv", "bravo-auto.lv"], batch: 30, delayMs: 3000, everyMin: 10 } as const;

/**
 * Meklēšanas filtrs „Tuvumā” (2026-12-19, no īpašuma atskaites datiem): sludinājuma attālums līdz tuvākajam objektam
 * (listings.dist_*, aizpilda src/lib/nearby-sync.ts tikai ielas precizitātes koordinātām). `m` – robeža metros.
 */
export const NEAR_FILTERS = [
  { key: "stop", col: "distStop", m: 500, label: "Pietura līdz 500 m" },
  { key: "school", col: "distSchool", m: 1000, label: "Skola līdz 1 km" },
  { key: "kindergarten", col: "distKindergarten", m: 800, label: "Bērnudārzs līdz 800 m" },
  { key: "shop", col: "distShop", m: 500, label: "Veikals līdz 500 m" },
  { key: "park", col: "distPark", m: 800, label: "Parks līdz 800 m" },
] as const;
/** Energoefektivitātes klases no labākās (BIS sertifikāti); filtrs `eclass` = „ne sliktāka par” */
export const ENERGY_CLASSES = ["A+", "A", "B", "C", "D", "E", "F", "G"] as const;
/** nearby-sync: porcija, pauze un pārrēķins pēc dienām (OSM atjaunojas reizi nedēļā) */
export const NEARBY_SYNC = { batch: 300, pauseMs: 60_000, idleMs: 30 * 60_000, refreshDays: 30 } as const;

/** VZD kadastra atvērtie teksta dati (src/lib/importers/cadastre.ts): reizi mēnesī naktī; ne agrāk par NOT_BEFORE */
export const CADASTRE = { PACKAGE: "kadastra-informacijas-sistemas-atvertie-dati", REFRESH_DAYS: 30, BATCH: 1000, MIN_ROWS: 1_000_000, NOT_BEFORE: "2026-12-21T02:00:00Z" } as const;
