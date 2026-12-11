// Fakti no pārdevēja apraksta (lietotājs atļāva 2026-12-08: „jo vairāk faktu, jo labāk”).
// Aprakstu NEGLABĀJAM un nepārrakstām – nolasām tikai šos konkrētos faktus (atslēgas) ar regulārām izteiksmēm
// (bez AI, tāpēc neko neizdomā), un sludinājuma lapā par tiem rakstām paši savus teikumus (4 valodās, caur t()).
// Teksts: ss.com sludinājuma lapas apraksts (LV/RU), autoplius latviskais tulkojums + oriģināls (LT).

type Rule = { key: string; re: RegExp; neg?: boolean };

// vārda sākums (JS \b neatpazīst garumzīmes un kirilicu)
const B = "(?<![\\p{L}\\p{N}])";
const r = (src: string) => new RegExp(`${B}(?:${src})`, "iu");

/** Fakta atslēga → latviešu teikums (tulkojumi src/i18n/{en,ru,lt}.ts). „imported:XX” – sk. IMPORT_COUNTRY. */
export const SELLER_FACT_LABEL: Record<string, string> = {
  one_owner: "Viens īpašnieks",
  service_history: "Ir servisa vēsture",
  dealer_service: "Apkalpots pie dīlera",
  recent_service: "Nesen veikta apkope",
  oil_changed: "Nesen mainīta eļļa",
  timing_belt: "Nomainīta gāzes sadales siksna vai ķēde",
  new_clutch: "Nomainīts sajūgs",
  new_brakes: "Nomainītas bremzes",
  new_tires: "Jaunas riepas",
  two_tire_sets: "Divi riepu komplekti (ziemas un vasaras)",
  new_battery: "Jauns akumulators",
  no_rust: "Bez rūsas",
  no_accidents: "Nav bijis avārijās",
  genuine_mileage: "Oriģināls nobraukums",
  two_keys: "Divas atslēgas",
  non_smoker: "Nesmēķētāja auto",
  garage_kept: "Glabāts garāžā",
  bought_lv: "Pirkts Latvijā",
  no_investment: "Nav vajadzīgi ieguldījumi",
  warranty: "Ar garantiju",
  leasing: "Iespējams līzings",
  exchange: "Iespējama maiņa",
  negotiable: "Cena runājama",
  renovated: "Pēc remonta",
  house_renovated: "Renovēta vai siltināta māja",
  furnished: "Mēbelēts",
  pets_allowed: "Atļauti mājdzīvnieki",
  new_windows: "Jauni logi",
  new_plumbing: "Nomainītas komunikācijas",
  no_agents: "Bez starpniekiem",
  ready_to_move: "Var uzreiz ievākties",
  declaration: "Iespējama deklarēšanās",
  no_encumbrance: "Bez apgrūtinājumiem",
};

/** Valsts, no kuras auto ievests: atslēga „imported:DE” → „Ievests no Vācijas”. */
export const IMPORT_COUNTRY: Record<string, string> = {
  DE: "Ievests no Vācijas", SE: "Ievests no Zviedrijas", NL: "Ievests no Nīderlandes", BE: "Ievests no Beļģijas", FR: "Ievests no Francijas",
  IT: "Ievests no Itālijas", CH: "Ievests no Šveices", DK: "Ievests no Dānijas", NO: "Ievests no Norvēģijas", AT: "Ievests no Austrijas",
  US: "Ievests no ASV", CA: "Ievests no Kanādas", GB: "Ievests no Lielbritānijas", FI: "Ievests no Somijas", JP: "Ievests no Japānas",
};
const COUNTRY_STEMS: [string, string][] = [
  ["DE", "vācij|германи|vokietij|germany"], ["SE", "zviedrij|швеци|švedij|sweden"], ["NL", "nīderland|holand|голланди|нидерланд|olandij|nyderland|netherlands|holland"],
  ["BE", "beļģij|бельги|belgij|belgium"], ["FR", "francij|франци|prancūzij|france"], ["IT", "itālij|итали|italij|italy"],
  ["CH", "šveic|швейцари|šveicarij|switzerland"], ["DK", "dānij|дани|danij|denmark"], ["NO", "norvēģij|норвеги|norvegij|norway"],
  ["AT", "austrij|австри|austria"], ["US", "asv|amerik|сша|америк|jav|usa"], ["CA", "kanād|канад|kanad|canada"],
  ["GB", "anglij|lielbritānij|англи|британи|didžiosios britanij|uk"], ["FI", "somij|финлянди|suomij|finland"], ["JP", "japān|япони|japonij|japan"],
];

const VEHICLE: Rule[] = [
  { key: "one_owner", re: r("(?:1|viens|pirmais|vienīgais)\\s*(?:īpašniek|saimniek)|один\\s+владел|1\\s*владел|перв\\S*\\s+владел|(?:vienas|pirmas)\\s+savinink|1\\s*savinink|(?:one|first|1)\\s+owner") },
  { key: "service_history", re: r("servisa\\s+(?:grāmat|vēstur)|apkop\\S*\\s+vēstur|сервисн\\S*\\s+книж|истори\\S*\\s+(?:обслуж|сервис)|serviso\\s+(?:knyg|istorij)|service\\s+(?:book|history)") },
  { key: "dealer_service", re: r("(?:apkalpot|apkopt|servisēt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+){0,2}dīler|dīlera\\s+servis|обслуж\\S*\\s+(?:[^\\s.,;:!?]+\\s+){0,2}дилер|aptarnaut\\S*\\s+(?:[^\\s.,;:!?]+\\s+){0,2}atstov|dealer\\s+serviced") },
  { key: "recent_service", re: r("(?:nesen|tikko|svaigi|nule)\\s+(?:[^\\s.,;:!?]+\\s+)?(?:apkop|servis)|(?:veikta|izdarīta)\\s+(?:[^\\s.,;:!?]+\\s+)?apkope|apkope\\s+(?:veikta|izdarīta)|свеж\\S*\\s+то(?![\\p{L}])|недавно\\s+(?:[^\\s.,;:!?]+\\s+)?(?:то(?![\\p{L}])|обслуж)|neseniai\\s+(?:[^\\s.,;:!?]+\\s+)?aptarnav") },
  { key: "oil_changed", re: r("eļļ\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomainīt|mainīt|maiņa)|(?:nomainīt|mainīt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+){0,3}eļļ|масл\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:замен|поменя)|замен\\S*\\s+масл|tepal\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?pakeist") },
  { key: "timing_belt", re: r("(?:zobsiksn|sadales\\s+(?:siksn|ķēd)|ķēd)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomain|mainīt|jaun)|(?:nomain|mainīt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:zobsiksn|sadales|ķēd)|грм\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:замен|нов)|(?:замен|нов)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:грм|цеп)|paskirstymo\\s+(?:dirž|grandin)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:pakeist|nauj)") },
  { key: "new_clutch", re: r("(?:jaun|nomainīt|mainīt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?sajūg|sajūg\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomain|jaun)|сцеплени\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:замен|нов)|нов\\S*\\s+сцеплени|sankab\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:pakeist|nauj)") },
  { key: "new_brakes", re: r("(?:jaun|nomainīt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?brem[zž]|brem[zž]\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomain|jaun)|тормоз\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:замен|нов)|нов\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?тормоз|stabd\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:pakeist|nauj)") },
  { key: "new_tires", re: r("jaun\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?riep|riep\\S*\\s+(?:ir\\s+)?jaun|нов\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:шин|резин)|(?:шин|резин)\\S*\\s+нов|naujos\\s+(?:[^\\s.,;:!?]+\\s+)?padang") },
  { key: "two_tire_sets", re: r("(?:ziemas|vasaras)\\s+(?:un|\\+|ar)\\s+(?:ziemas|vasaras)\\s+riep|(?:2|divi|divos)\\s+(?:[^\\s.,;:!?]+\\s+)?(?:riepu\\s+)?komplekt\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?riep|(?:2|divi)\\s+riepu\\s+komplekt|зимн\\S*\\s+(?:и|\\+)\\s+летн|летн\\S*\\s+(?:и|\\+)\\s+зимн|два\\s+комплекта\\s+(?:шин|резин|колёс|колес)|žiemin\\S*\\s+ir\\s+vasarin|vasarin\\S*\\s+ir\\s+žiemin") },
  { key: "new_battery", re: r("jaun\\S*\\s+akumulator|akumulator\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomain|jaun)|нов\\S*\\s+аккумулятор|naujas\\s+akumuliator") },
  { key: "no_rust", re: r("bez\\s+rūs|nav\\s+(?:[^\\s.,;:!?]+\\s+)?rūs|nerūsē|без\\s+(?:[^\\s.,;:!?]+\\s+)?ржавчин|ржавчин\\S*\\s+нет|be\\s+rūdž|rūdžių\\s+nėra|rust[\\s-]?free|no\\s+rust"), neg: true },
  { key: "no_accidents", re: r("nav\\s+(?:bijis\\s+|bijusi\\s+)?sist|nesist|bez\\s+avārij|nav\\s+(?:bijis\\s+|bijusi\\s+)?(?:avārij|cietus)|не\\s?бит|без\\s+дтп|nedaužt|nebuvo\\s+daužt|accident[\\s-]?free|no\\s+accidents"), neg: true },
  { key: "genuine_mileage", re: r("(?:oriģināl|īst|reāl|garantēt|pārbaudām)\\S*\\s+nobraukum|nobraukum\\S*\\s+(?:ir\\s+)?(?:oriģināl|reāl|garantēt|pārbaudām|īst)|реальн\\S*\\s+пробег|пробег\\S*\\s+(?:родн|реальн|оригинал)|родн\\S*\\s+пробег|tikra\\s+rida|rida\\s+(?:tikra|garantuot)|genuine\\s+mileage") },
  { key: "two_keys", re: r("(?:2|divas|abas)\\s+(?:[^\\s.,;:!?]+\\s+)?atslēg|(?:два|2)\\s+ключ|(?:2|du)\\s+rakt|(?:two|2)\\s+keys") },
  { key: "non_smoker", re: r("nesmēķētāj|nav\\s+smēķēt|некурящ|не\\s+курил|nerūk|non[\\s-]?smok"), neg: true },
  { key: "garage_kept", re: r("garāž\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:glabāt|turēt|stāvēj)|(?:glabāt|turēt)\\S*\\s+garāž|гаражн\\S*\\s+хранен|хранил\\S*\\s+в\\s+гараж|laikyt\\S*\\s+garaž|garage[\\s-]?kept") },
  { key: "bought_lv", re: r("(?:pirkt|iegādāt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?latvijā|latvijā\\s+(?:[^\\s.,;:!?]+\\s+)?(?:pirkt|iegādāt)|куплен\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?в\\s+латви|салонн\\S*\\s+латви") },
  { key: "no_investment", re: r("(?:nav\\s+vajadzīg|nevajag|neprasa|nav\\s+nepieciešam)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?ieguldījum|bez\\s+ieguldījum|вложений\\s+не\\s+требует|без\\s+вложений|investicijų\\s+nereik"), neg: true },
  { key: "warranty", re: r("garantij|гаранти|warranty") },
  { key: "leasing", re: r("līzing|лизинг|lizing|leasing") },
  { key: "exchange", re: r("(?:iespējam|varu|interesē|apskatīšu)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?maiņ|maiņ\\S*\\s+(?:iespējam|pret)|обмен|keitim|apsikeist") },
  { key: "negotiable", re: r("(?:cena|cenā)\\s+(?:[^\\s.,;:!?]+\\s+)?(?:runājam|kaulēt)|kaulēšan|торг(?![\\p{L}])|torg(?![\\p{L}])|derėtis|negotiable") },
];

const PROPERTY: Rule[] = [
  { key: "renovated", re: r("(?:pēc|veikts|veikt|svaig\\S*|jaun\\S*|eiro|kvalitatīv\\S*|kapitāl\\S*)\\s+(?:[^\\s.,;:!?]+\\s+)?remont|renovēt\\S*\\s+dzīvokl|после\\s+(?:[^\\s.,;:!?]+\\s+)?ремонт|евроремонт|свеж\\S*\\s+ремонт|suremontuot|po\\s+remonto") },
  { key: "house_renovated", re: r("(?:renovēt|siltināt)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:māj|ēk)|(?:māja|ēka)\\s+(?:ir\\s+)?(?:renovēt|siltināt)|реновированн\\S*\\s+дом|утепл\\S*\\s+дом|дом\\s+(?:[^\\s.,;:!?]+\\s+)?(?:реновирован|утеплён|утеплен)|renovuot\\S*\\s+nam") },
  { key: "furnished", re: r("mēbelēt|ar\\s+mēbelēm|меблирован|с\\s+мебелью|su\\s+baldais|furnished") },
  { key: "pets_allowed", re: r("(?:mājdzīvniek|dzīvniek)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:atļaut|var\\b|pieņem)|можно\\s+с\\s+(?:домашн\\S*\\s+)?животн|gyvūnai\\s+(?:[^\\s.,;:!?]+\\s+)?leidžiam|pets\\s+(?:are\\s+)?(?:allowed|welcome)") },
  { key: "new_windows", re: r("(?:jaun|nomainīt|pakešu|plastikāt)\\S*\\s+logi|logi\\s+(?:[^\\s.,;:!?]+\\s+)?(?:nomainīt|jaun)|стеклопакет|нов\\S*\\s+окна|(?:plastikiniai|nauji)\\s+langai") },
  { key: "new_plumbing", re: r("(?:nomainīt|jaun)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:stāvvad|caurul|santehnik|komunikācij|elektroinstal)|(?:замен|нов)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:стояк|труб|сантехник|коммуникац|проводк)") },
  { key: "no_agents", re: r("bez\\s+(?:[^\\s.,;:!?]+\\s+)?(?:starpniek|komisij)|без\\s+(?:[^\\s.,;:!?]+\\s+)?(?:посредник|комисси)|be\\s+tarpinink|no\\s+(?:agents|commission)"), neg: true },
  { key: "ready_to_move", re: r("(?:var|uzreiz)\\s+(?:[^\\s.,;:!?]+\\s+)?(?:ievākties|dzīvot)|gatavs\\s+dzīvošanai|можно\\s+(?:сразу\\s+)?(?:заезжать|въезжать|жить)|galima\\s+(?:iš\\s+karto\\s+)?gyventi") },
  { key: "declaration", re: r("(?:iespējam|var)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?deklarē|deklarēšan\\S*\\s+(?:iespējam|atļaut)|можно\\s+(?:за)?деклар|деклараци\\S*\\s+возможн") },
  { key: "no_encumbrance", re: r("bez\\s+(?:[^\\s.,;:!?]+\\s+)?(?:parād|apgrūtinājum)|без\\s+(?:[^\\s.,;:!?]+\\s+)?(?:долг|обременен)|be\\s+(?:skol|apsunkinim)"), neg: true },
  { key: "negotiable", re: r("(?:cena|cenā)\\s+(?:[^\\s.,;:!?]+\\s+)?(?:runājam|kaulēt)|kaulēšan|торг\\b|derėtis|negotiable") },
];

// noliegums tieši pirms atrastā („nav servisa grāmatas”, „без гарантии”, „be garantijos”), izņemot noteikumus, kas paši ir noliegumi
const NEG_BEFORE = /(?<![\p{L}\p{N}])(?:nav|bez|nebija|нет|без|не|nėra|be|no|not|without)\s+(?:[^\s.,;:!?]+\s+)?$/iu;
// noliegums tieši aiz atrastā („maiņa nav iespējama”, „гарантии нет”)
const NEG_AFTER = /^[^\s.,;:!?]*\s+(?:nav|нет|не|nėra|negalim|not|no)(?![\p{L}])/iu;

/** Faktu atslēgas no apraksta (tikai atrastās; neatrastais nenozīmē „nē”). */
export function detectSellerFacts(kind: "vehicle" | "property", ...texts: (string | null | undefined)[]): string[] {
  const text = texts.filter(Boolean).join(" \n ").replace(/\s+/g, " ").slice(0, 6000);
  if (text.length < 10) return [];
  const out: string[] = [];
  for (const rule of kind === "vehicle" ? VEHICLE : PROPERTY) {
    const m = rule.re.exec(text);
    if (!m) continue;
    if (!rule.neg && NEG_BEFORE.test(text.slice(Math.max(0, m.index - 25), m.index))) continue;
    if (!rule.neg && NEG_AFTER.test(text.slice(m.index + m[0].length, m.index + m[0].length + 20))) continue;
    out.push(rule.key);
  }
  if (kind === "vehicle") {
    for (const [code, stems] of COUNTRY_STEMS) {
      // „ievests no Vācijas”, „auto no ASV”, „пригнан из Германии”, „atvežtas iš Vokietijos”
      const re = new RegExp(`${B}(?:ievest|atvest|atvedu|atvests|tikko|svaigi|auto|automašīn|mašīn|пригна|привез|ввез|из|atvež|iš|imported)\\S*\\s+(?:[^\\s.,;:!?]+\\s+)?(?:no\\s+|из\\s+|iš\\s+|from\\s+)?(?:${stems})`, "iu");
      if (re.test(text)) { out.push(`imported:${code}`); break; }
    }
  }
  return out;
}

/** Atslēga → latviešu teikums (t() atslēga). */
export const sellerFactLabel = (key: string) => key.startsWith("imported:") ? IMPORT_COUNTRY[key.slice(9)] ?? null : SELLER_FACT_LABEL[key] ?? null;

/** Filtrā rādāmie fakti (meklēšanas parametrs `ff`, lietotājs 2026-12-11). Valstis – `imported:XX` ar IMPORT_COUNTRY. */
export const FACT_FILTERS = {
  vehicle: ["one_owner", "service_history", "dealer_service", "no_accidents", "no_rust", "genuine_mileage", "two_keys", "two_tire_sets", "garage_kept", "non_smoker", "bought_lv", "warranty", "leasing", "exchange"],
  property: ["no_agents", "renovated", "house_renovated", "furnished", "new_windows", "pets_allowed", "ready_to_move", "declaration", "negotiable"],
} as const;

export const isFactKey = (k: string) => k in SELLER_FACT_LABEL || (k.startsWith("imported:") && k.slice(9) in IMPORT_COUNTRY);
