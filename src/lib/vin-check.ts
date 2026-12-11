// VIN pārbaude (/vin-parbaude): 1) mūsu pašu sludinājumu vēsture ar šo VIN, 2) Google meklēšana caur Gemini
// („Google Search grounding”). Izsoļu un vēstures lapas (Copart, IAAI, bidfax, stat.vin…) pašas NEATVERAM un
// robotu pārbaudes neapejam – redzam tikai to, ko Google ir indeksējis. Katru atradumu pārbaudām: avotam jābūt
// starp Google atgrieztajām saitēm, un augsta ticamība tikai tad, ja precīzais VIN ir saites adresē.
// Īpašnieku persondatus nerādām. „Nekas nav atrasts” ≠ „tīra vēsture”.
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { listings, makes, models, vinReports } from "@/db/schema";
import { VIN_CHECK } from "@/lib/constants";

export type Confidence = "high" | "medium" | "low";

export type VinFinding = {
  type: "listing" | "auction" | "damage" | "mileage" | "recall" | "other";
  date: string | null;
  title: string;
  description: string;
  mileageKm: number | null;
  priceEur: number | null;
  priceText: string | null;
  country: string | null;
  sourceName: string;
  sourceUrl: string | null;
  confidence: Confidence;
};

export type OwnListing = {
  id: string;
  title: string;
  source: string;
  status: string;
  price: number | null;
  mileageKm: number | null;
  year: number | null;
  createdAt: string;
};

export type VinReport = {
  vinMasked: string;
  checkedAt: string;
  lang: string;
  summary: string;
  vehicle: { make: string | null; model: string | null; year: number | null; fuel: string | null; engine: string | null };
  own: OwnListing[];
  findings: VinFinding[];
  sourcesChecked: { domain: string; url: string; vinInUrl: boolean }[];
  /** tieši vaicātie avoti, kas neatbildēja vai rādīja robotu pārbaudi (to neapejam) */
  sourcesUnavailable?: { domain: string; reason: string }[];
  /** pretrunas starp avotiem (piem., viens raksta „pārdots”, cits „nepārdots”) – rādām, nesapludinām */
  conflicts?: string[];
  queries: string[];
  warnings: string[];
  error?: string;
};

/** 17 zīmes, bez I, O, Q; atstarpes un domuzīmes noņem, lielie burti. */
export function normalizeVin(raw: string): string {
  return raw.toUpperCase().replace(/[\s\-.]/g, "");
}
export function isValidVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}
/** Ziemeļamerikas VIN kontrolcipars (9. zīme). Eiropas VIN to bieži neievēro – tikai brīdinājums. */
export function vinCheckDigitOk(vin: string): boolean {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const w = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += (/\d/.test(vin[i]) ? Number(vin[i]) : map[vin[i]] ?? 0) * w[i];
  const c = sum % 11;
  return vin[8] === (c === 10 ? "X" : String(c));
}
export const maskVin = (vin: string) => vin.slice(0, 11) + "******";
export const vinHash = (vin: string) => createHash("sha256").update(`vv-vin:${vin}`).digest("hex");

/** Mūsu sludinājumi ar šo VIN (visi statusi – arī noņemtie). */
async function ownHistory(vin: string): Promise<OwnListing[]> {
  const rows = await db
    .select({
      id: listings.id, title: listings.title, source: listings.source, status: listings.status, price: listings.price,
      mileageKm: listings.mileageKm, year: listings.year, createdAt: listings.createdAt,
    })
    .from(listings)
    .where(sql`upper(${listings.vin}) = ${vin}`)
    .orderBy(desc(listings.createdAt))
    .limit(20);
  return rows.map((r) => ({ ...r, price: r.price ?? null, createdAt: r.createdAt.toISOString() }));
}

const LANG_NAME: Record<string, string> = { lv: "latviešu", en: "English", ru: "русский", lt: "lietuvių" };

const PROMPT = (vin: string, lang: string) => `Tu esi lietotu auto vēstures pētnieks. Atrodi publiski pieejamu informāciju par automašīnu ar VIN ${vin}.
Meklē Google ar precīzu VIN (ar pēdiņām un bez), arī kopā ar vārdiem: copart, iaai, auction, bidfax, stat.vin, bid.cars, autoauctionhistory, sludinājums, mileage.
Noteikumi:
- Izmanto TIKAI meklēšanas rezultātus. Neizdomā faktus, datumus, nobraukumu vai bojājumus.
- Atradums der tikai tad, ja avotā redzams TIEŠI šis VIN (visas 17 zīmes). Līdzīgs VIN neder.
- Nerādi īpašnieku vārdus, adreses, tālruņus, e-pastus.
- Neraksti, ka auto ir "tīrs". Ja nekas nav atrasts, findings = [].
- Teksta laukus (summary, title, description) raksti valodā: ${LANG_NAME[lang] ?? "latviešu"}.
Atbildi TIKAI ar JSON (bez \`\`\`), formā:
{"vehicle":{"make":null,"model":null,"year":null,"fuel":null,"engine":null},
 "summary":"1–3 teikumi",
 "findings":[{"type":"auction|damage|listing|mileage|recall|other","date":"YYYY-MM-DD vai null","title":"","description":"ko avots saka: bojājums, nobraukums, izsoles cena u.c.","mileage_km":null,"price_eur":null,"price_text":"cena ar valūtu kā avotā vai null","country":null,"source_name":"domēns","source_url":"pilna saite vai null"}]}`;

type GeminiOut = {
  vehicle?: { make?: unknown; model?: unknown; year?: unknown; fuel?: unknown; engine?: unknown };
  summary?: unknown;
  findings?: Record<string, unknown>[];
};

const str = (v: unknown, max = 300) => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim().slice(0, max) : null);
const int = (v: unknown, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
};
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** Gemini grounding saites ir pāradresācijas (vertexaisearch…); īsto adresi nolasām no Location galvenes (lapu neatveram). */
async function resolveRedirect(uri: string): Promise<string> {
  if (!/grounding-api-redirect/.test(uri)) return uri;
  try {
    const r = await fetch(uri, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5000) });
    return r.headers.get("location") || uri;
  } catch {
    return uri;
  }
}

/** Modeļi pēc kārtas: ja viens atbild 429/404 (kvota, nav pieejams), mēģina nākamo. */
const vinModels = () =>
  (process.env.GEMINI_VIN_MODELS || [process.env.GEMINI_VIN_MODEL, process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-2.5-flash"].filter(Boolean).join(","))
    .split(",").map((m) => m.trim()).filter((m, i, a) => m && a.indexOf(m) === i);

async function geminiCall(body: Record<string, unknown>, timeoutMs: number): Promise<Record<string, unknown>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY nav iestatīta");
  let last = "";
  for (const model of vinModels()) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return (await res.json()) as Record<string, unknown>;
    last = `Gemini ${model} ${res.status}: ${(await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300)}`;
    if (res.status !== 429 && res.status !== 404 && res.status !== 400) break;
  }
  throw new Error(last);
}

async function geminiSearch(vin: string, lang: string): Promise<{ out: GeminiOut | null; chunks: { url: string; title: string }[]; queries: string[] }> {
  const json = await geminiCall({
    contents: [{ role: "user", parts: [{ text: PROMPT(vin, lang) }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0, maxOutputTokens: 2500 },
  }, 60_000);
  const data = json as {
    candidates?: {
      content?: { parts?: { text?: string }[] };
      groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] };
    }[];
  };
  const c = data.candidates?.[0];
  const text = c?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const raw = (c?.groundingMetadata?.groundingChunks ?? []).map((g) => ({ uri: g.web?.uri ?? "", title: g.web?.title ?? "" })).filter((g) => g.uri);
  const chunks = await Promise.all(raw.slice(0, 20).map(async (g) => ({ url: await resolveRedirect(g.uri), title: g.title })));
  let out: GeminiOut | null = null;
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      out = JSON.parse(m[0]) as GeminiOut;
    } catch {
      out = null;
    }
  }
  return { out, chunks, queries: (c?.groundingMetadata?.webSearchQueries ?? []).slice(0, 10) };
}

/** Gemini atradumi → tikai tie, kuru avots ir Google atgrieztajās saitēs; ticamība pēc VIN saites adresē. */
function verifyFindings(vin: string, out: GeminiOut | null, chunks: { url: string; title: string }[]): VinFinding[] {
  const types = new Set(["listing", "auction", "damage", "mileage", "recall", "other"]);
  const res: VinFinding[] = [];
  for (const f of out?.findings ?? []) {
    const url = str(f.source_url, 500);
    const name = str(f.source_name, 80) ?? (url ? host(url) : "");
    // atbilstošā Google saite: tā pati adrese, citādi tas pats domēns
    const dom = (url ? host(url) : "") || name.replace(/^www\./, "").toLowerCase();
    const exact = url ? chunks.find((c) => c.url.split("#")[0] === url.split("#")[0]) : undefined;
    const sameHost = chunks.filter((c) => host(c.url) === dom || c.title.toLowerCase() === dom);
    const grounded = exact ?? sameHost.find((c) => c.url.toUpperCase().includes(vin)) ?? sameHost[0];
    if (!grounded) continue; // avots nav meklēšanas rezultātos → izdomāts, nerādām
    const finalUrl = grounded.url.startsWith("http") && !/grounding-api-redirect/.test(grounded.url) ? grounded.url : url;
    const vinInUrl = (finalUrl ?? "").toUpperCase().includes(vin);
    const type = String(f.type ?? "other");
    res.push({
      type: (types.has(type) ? type : "other") as VinFinding["type"],
      date: str(f.date, 10)?.match(/^\d{4}(-\d{2}(-\d{2})?)?$/) ? str(f.date, 10) : null,
      title: str(f.title, 160) ?? name,
      description: str(f.description, 600) ?? "",
      mileageKm: int(f.mileage_km, 0, 2_000_000),
      priceEur: int(f.price_eur, 1, 5_000_000),
      priceText: str(f.price_text, 40),
      country: str(f.country, 40),
      sourceName: name || host(finalUrl ?? ""),
      sourceUrl: finalUrl,
      confidence: vinInUrl ? "high" : exact ? "medium" : "low",
    });
  }
  return res.slice(0, 15);
}


// ---------- Tiešie avoti ----------
// Vaicājam lapas, ko avota robots.txt atļauj (pārbaudīts 2026-12-11: stat.vin atļauj /cars/, bid.cars – /en/lot/).
// Vispirms parasts HTTP; ja avots rāda robotu pārbaudi (Cloudflare u.c.) vai 403/429 – reāls pārlūks (Playwright),
// kā autoplius/city24 importētājiem (lietotājs atļāva 2026-12-11; izslēdz ar VIN_BROWSER=off). CAPTCHA risināšanas
// servisus neizmantojam. Lapu saturu neglabājam – tikai mūsu atskaites faktus un saiti.
const UA = "Mozilla/5.0 (compatible; VienaVietaBot/1.0; +https://vienavieta.lv/dati)";

type Page = { url: string; domain: string; text: string };

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

// ---- reāls pārlūks: viens vienlaikus, aizveram pēc katras pārbaudes (atmiņa) ----
let browserChain: Promise<unknown> = Promise.resolve();
let vinBrowser: Promise<import("playwright").BrowserContext> | null = null;

async function vinContext() {
  if (!vinBrowser) {
    vinBrowser = (async () => {
      const { chromium } = await import("playwright");
      const b = await chromium.launch({ headless: true, timeout: 30_000, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled"] });
      return b.newContext({ locale: "en-US", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" });
    })().catch((e) => {
      vinBrowser = null;
      throw e;
    });
  }
  return vinBrowser;
}

async function closeVinBrowser() {
  const c = vinBrowser;
  vinBrowser = null;
  if (c) await c.then((ctx) => ctx.browser()?.close()).catch(() => {});
}

/** Lapa reālā pārlūkā: gaida, līdz pārbaude beidzas un lapā parādās VIN (līdz 3 mēģinājumiem). */
async function browserPage(url: string, vin: string): Promise<string | null> {
  const ctx = await vinContext();
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 40_000 });
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await page.waitForFunction((v) => document.body?.innerText.toUpperCase().includes(v), vin, { timeout: 25_000 });
        return await page.content();
      } catch {
        const title = await page.title().catch(() => "");
        console.log("vin-check browser wait:", attempt, title.slice(0, 80));
        if (!/just a moment|attention required|cloudflare|checking/i.test(title)) return null; // lapa ielādējās, bet VIN nav
        if (attempt < 3) await page.reload({ waitUntil: "domcontentloaded", timeout: 40_000 }).catch(() => {});
      }
    }
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}

async function fetchViaBrowser(url: string, vin: string): Promise<{ page?: Page; html?: string; unavailable?: string }> {
  if (process.env.VIN_BROWSER === "off") return { unavailable: "robot_check" };
  const run = browserChain.then(async () => {
    try {
      const html = await browserPage(url, vin);
      return html ? { page: { url, domain: host(url), text: htmlToText(html) }, html } : { unavailable: "robot_check" };
    } catch (e) {
      console.error("vin-check browser:", e instanceof Error ? e.message.slice(0, 200) : e);
      return { unavailable: "browser_error" };
    }
  });
  browserChain = run.catch(() => {});
  return run;
}

async function fetchPage(url: string, vin: string): Promise<{ page?: Page; html?: string; unavailable?: string }> {
  const r = await fetchPlain(url);
  if (r.unavailable && /robot_check|http_403|http_429|http_503/.test(r.unavailable)) return fetchViaBrowser(url, vin);
  return r;
}

async function fetchPlain(url: string): Promise<{ page?: Page; html?: string; unavailable?: string }> {
  const domain = host(url);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html", "accept-language": "en" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    const html = await r.text();
    if (/cf-chl|challenge-platform|Just a moment\.\.\.|captcha/i.test(html.slice(0, 20_000)) && r.status >= 400) return { unavailable: "robot_check" };
    if (r.status === 404 || r.status === 410) return {};
    if (!r.ok) return { unavailable: `http_${r.status}` };
    return { page: { url: r.url || url, domain, text: htmlToText(html) }, html };
  } catch {
    return { unavailable: "timeout" };
  }
}

/** stat.vin + bid.cars (lotu numuri no stat.vin un Google saitēm). Lapa der tikai, ja tajā ir precīzais VIN. */
async function directSources(vin: string, extraUrls: string[]): Promise<{ pages: Page[]; unavailable: { domain: string; reason: string }[] }> {
  const pages: Page[] = [];
  const unavailable: { domain: string; reason: string }[] = [];
  const add = (r: { page?: Page; unavailable?: string; html?: string }, domain: string) => {
    console.log("vin-check source:", domain, r.unavailable ?? (r.page ? (r.page.text.toUpperCase().includes(vin) ? "ok" : `no_vin len=${r.page.text.length} title=${(r.html ?? "").match(/<title>([^<]{0,80})/i)?.[1] ?? ""}`) : "not_found"));
    if (r.unavailable) unavailable.push({ domain, reason: r.unavailable });
    else if (r.page && r.page.text.toUpperCase().includes(vin)) pages.push(r.page);
  };

  const stat = await fetchPage(`https://stat.vin/cars/${vin}`, vin);
  add(stat, "stat.vin");

  // bid.cars loti: no Google saitēm un no stat.vin teksta (IAAI → "0-", Copart → "1-")
  const lots = new Set<string>();
  for (const u of extraUrls) {
    const m = u.match(/bid\.cars\/\w+\/lot\/(\d-\d{6,10})/);
    if (m) lots.add(m[1]);
  }
  const st = stat.html ?? "";
  for (const m of st.matchAll(/bid\.cars\/\w+\/lot\/(\d-\d{6,10})/g)) lots.add(m[1]);
  const sText = stat.page?.text ?? "";
  for (const m of sText.matchAll(/(?:lot|лот)\s*(?:#|№|no\.?|number)?\s*[:\-]?\s*(\d{7,10})/gi)) {
    const around = sText.slice(Math.max(0, (m.index ?? 0) - 300), (m.index ?? 0) + 300);
    if (/iaai|insurance auto/i.test(around)) lots.add(`0-${m[1]}`);
    if (/copart/i.test(around)) lots.add(`1-${m[1]}`);
    if (!/iaai|insurance auto|copart/i.test(around)) { lots.add(`0-${m[1]}`); lots.add(`1-${m[1]}`); }
  }
  for (const lot of [...lots].slice(0, 4)) {
    const r = await fetchPage(`https://bid.cars/en/lot/${lot}/${vin}`, vin);
    add(r, "bid.cars");
    if (r.unavailable) break;
  }
  return { pages: pages.filter((p, i, a) => a.findIndex((x) => x.domain === p.domain && x.text === p.text) === i), unavailable: unavailable.filter((u, i, a) => a.findIndex((x) => x.domain === u.domain) === i && !pages.some((p) => p.domain === u.domain)) };
}

const EXTRACT_PROMPT = (vin: string, lang: string, pages: Page[]) => `No dotajām lapām izvelc faktus par automašīnu ar VIN ${vin}. Izmanto TIKAI šo lapu tekstu, neko neizdomā.
Katrs izsoles mēģinājums / sludinājums = atsevišķs ieraksts ar avota numuru. NESAPLUDINI avotus: ja avoti atšķiras (pārdots/nepārdots, cena, datums, nobraukums), ieraksti abas versijas un pretrunu pievieno "conflicts".
Nobraukumu jūdzēs pārrēķini km (1 mi = 1.609 km) un saglabā oriģinālu aprakstā. Cenu ASV dolāros raksti price_text (piem. "$11,000"), price_eur atstāj null.
Nerādi personu vārdus, adreses, tālruņus (apdrošinātāja vai uzņēmuma nosaukums drīkst).
Teksta lauki valodā: ${LANG_NAME[lang] ?? "latviešu"}.
Atbildi TIKAI ar JSON:
{"vehicle":{"make":null,"model":null,"year":null,"fuel":null,"engine":null},
 "summary":"1–3 teikumi tikai par atrasto",
 "findings":[{"source":1,"type":"auction|damage|listing|mileage|recall|other","date":"YYYY-MM-DD vai null","title":"piem. IAAI Pittsburgh-North, lots 32636002","description":"bojājumi, gaisa spilveni, dokuments, statuss","mileage_km":null,"price_text":null,"sale_status":"sold|not_sold|unknown","country":null}],
 "conflicts":["..."]}

${pages.map((p, i) => `=== AVOTS ${i + 1}: ${p.url} ===\n${p.text.slice(0, 12_000)}`).join("\n\n")}`;

async function extractFromPages(vin: string, lang: string, pages: Page[]): Promise<{ findings: VinFinding[]; conflicts: string[]; vehicle: GeminiOut["vehicle"]; summary: string | null }> {
  const types = new Set(["listing", "auction", "damage", "mileage", "recall", "other"]);
  // rezerve bez AI: avots ar precīzu VIN, bez detaļām
  const fallback = () => ({
    findings: pages.map((p): VinFinding => ({
      type: "other", date: null, title: p.domain, description: "", mileageKm: null, priceEur: null, priceText: null, country: null,
      sourceName: p.domain, sourceUrl: p.url, confidence: "high",
    })),
    conflicts: [], vehicle: undefined, summary: null,
  });
  if (!pages.length) return { findings: [], conflicts: [], vehicle: undefined, summary: null };
  try {
    const json = await geminiCall({
      contents: [{ role: "user", parts: [{ text: EXTRACT_PROMPT(vin, lang, pages) }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 3000, responseMimeType: "application/json" },
    }, 45_000);
    const text = ((json.candidates as { content?: { parts?: { text?: string }[] } }[] | undefined)?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    const out = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? "{}") as GeminiOut & { conflicts?: unknown[]; findings?: Record<string, unknown>[] };
    const findings: VinFinding[] = [];
    for (const f of out.findings ?? []) {
      const page = pages[Number(f.source) - 1];
      if (!page) continue;
      const type = String(f.type ?? "other");
      const status = String(f.sale_status ?? "");
      const desc = str(f.description, 600) ?? "";
      findings.push({
        type: (types.has(type) ? type : "other") as VinFinding["type"],
        date: str(f.date, 10)?.match(/^\d{4}(-\d{2}(-\d{2})?)?$/) ? str(f.date, 10) : null,
        title: str(f.title, 160) ?? page.domain,
        description: [desc, status === "sold" ? "✓ sold" : status === "not_sold" ? "✗ not sold" : ""].filter(Boolean).join(" · "),
        mileageKm: int(f.mileage_km, 0, 2_000_000),
        priceEur: null,
        priceText: str(f.price_text, 40),
        country: str(f.country, 40),
        sourceName: page.domain,
        sourceUrl: page.url,
        confidence: "high", // lapa vaicāta tieši pēc VIN un tajā ir precīzais VIN
      });
    }
    // katram avotam vismaz viens ieraksts
    for (const p of pages) if (!findings.some((f) => f.sourceUrl === p.url)) findings.push(fallback().findings.find((f) => f.sourceUrl === p.url)!);
    return { findings, conflicts: (out.conflicts ?? []).map((c) => str(c, 300)).filter((c): c is string => Boolean(c)).slice(0, 6), vehicle: out.vehicle, summary: str(out.summary, 600) };
  } catch (e) {
    console.error("vin-check extract:", e instanceof Error ? e.message.slice(0, 300) : e);
    return fallback();
  }
}

/** Pilna pārbaude (bez keša). */
export async function runVinCheck(vin: string, lang: string): Promise<VinReport> {
  const warnings: string[] = [];
  if (!vinCheckDigitOk(vin)) warnings.push("check_digit");
  const own = await ownHistory(vin);
  let findings: VinFinding[] = [];
  let sourcesChecked: VinReport["sourcesChecked"] = [];
  let queries: string[] = [];
  let summary = "";
  let vehicle: VinReport["vehicle"] = { make: null, model: null, year: null, fuel: null, engine: null };
  let error: string | undefined;
  let sourcesUnavailable: { domain: string; reason: string }[] = [];
  let conflicts: string[] = [];
  // 1) Google caur Gemini (var neizdoties – kvota); 2) tiešie avoti pēc VIN
  let grounded: { out: GeminiOut | null; chunks: { url: string; title: string }[] } = { out: null, chunks: [] };
  try {
    const g = await geminiSearch(vin, lang);
    grounded = g;
    queries = g.queries;
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 300) : String(e);
    console.error("vin-check:", error);
  }
  const direct = await directSources(vin, grounded.chunks.map((c) => c.url)).finally(() => closeVinBrowser());
  sourcesUnavailable = direct.unavailable;
  const ex = await extractFromPages(vin, lang, direct.pages);
  conflicts = ex.conflicts;
  const googleFindings = verifyFindings(vin, grounded.out, grounded.chunks)
    .filter((f) => !direct.pages.some((p) => p.domain === host(f.sourceUrl ?? "") || p.domain === f.sourceName));
  findings = [...ex.findings, ...googleFindings];
  sourcesChecked = [
    ...direct.pages.map((p) => ({ domain: p.domain, url: p.url, vinInUrl: p.url.toUpperCase().includes(vin) })),
    ...grounded.chunks
      .filter((c) => !/grounding-api-redirect/.test(c.url))
      .map((c) => ({ domain: host(c.url) || c.title, url: c.url, vinInUrl: c.url.toUpperCase().includes(vin) })),
  ].filter((s, i, a) => a.findIndex((x) => x.url === s.url) === i);
  if ((grounded.out?.findings?.length ?? 0) > googleFindings.length && !direct.pages.length) warnings.push("dropped_unverified");
  if (findings.length) {
    summary = ex.summary ?? str(grounded.out?.summary, 600) ?? "";
    const v = ex.vehicle ?? grounded.out?.vehicle;
    vehicle = {
      make: str(v?.make, 40), model: str(v?.model, 60), year: int(v?.year, 1950, 2030),
      fuel: str(v?.fuel, 30), engine: str(v?.engine, 40),
    };
  }
  // Google kļūda nav kritiska, ja tiešie avoti strādāja
  if (error && (direct.pages.length || !sourcesUnavailable.length)) error = undefined;
  // marka/modelis no mūsu sludinājumiem, ja Google nedeva
  if (!vehicle.make && own.length) {
    const r = await db
      .select({ make: makes.name, model: models.name, year: listings.year })
      .from(listings)
      .leftJoin(makes, eq(makes.id, listings.makeId))
      .leftJoin(models, eq(models.id, listings.modelId))
      .where(eq(listings.id, own[0].id))
      .limit(1);
    if (r[0]) vehicle = { ...vehicle, make: r[0].make ?? null, model: r[0].model ?? null, year: r[0].year ?? null };
  }
  return {
    vinMasked: maskVin(vin), checkedAt: new Date().toISOString(), lang, summary, vehicle, own, findings, sourcesChecked, sourcesUnavailable, conflicts, queries, warnings, error,
  };
}

/** Kešots rezultāts (tā pati valoda, ne vecāks par CACHE_DAYS), citādi null. */
export async function cachedVinReport(vin: string, lang: string): Promise<{ token: string; report: VinReport } | null> {
  const since = new Date(Date.now() - VIN_CHECK.CACHE_DAYS * 86_400_000);
  const rows = await db
    .select({ token: vinReports.token, report: vinReports.report })
    .from(vinReports)
    .where(and(eq(vinReports.vinHash, vinHash(vin)), gt(vinReports.createdAt, since)))
    .orderBy(desc(vinReports.createdAt))
    .limit(5);
  const hit = rows.find((r) => (r.report as VinReport).lang === lang && !(r.report as VinReport).error);
  return hit ? { token: hit.token, report: hit.report as VinReport } : null;
}

export async function saveVinReport(vin: string, report: VinReport): Promise<string> {
  const token = randomBytes(12).toString("base64url");
  await db.insert(vinReports).values({ vinHash: vinHash(vin), vinMasked: report.vinMasked, token, report: report as unknown as Record<string, unknown>, searches: report.queries.length });
  return token;
}

export async function vinReportByToken(token: string): Promise<VinReport | null> {
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(token)) return null;
  const r = await db.select({ report: vinReports.report }).from(vinReports).where(eq(vinReports.token, token)).limit(1);
  return (r[0]?.report as VinReport | undefined) ?? null;
}

/** Šodien veiktās jaunās (ne kešotās) pārbaudes – dienas budžetam. */
export async function vinChecksToday(): Promise<number> {
  const r = await db.execute(sql`select count(*)::int n from vin_reports where created_at > now() - interval '1 day'`);
  return Number((r.rows?.[0] as { n?: number } | undefined)?.n ?? 0);
}
