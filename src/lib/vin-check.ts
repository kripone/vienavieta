// VIN pārbaude (/vin-parbaude), vienkāršā versija (lietotājs 2026-12-11): mūsu sludinājumu vēsture ar šo VIN +
// VIENS Gemini Flash izsaukums ar Google Search un URL Context: promptā VIN un tiešā saite https://stat.vin/cars/<VIN>,
// Gemini pats nolasa lapu un, ja atrod izsoles lotu, arī bid.cars lotu lapu. Ja lots atrasts, bet bid.cars netika
// nolasīts, otrs (pēdējais) izsaukums ar bid.cars saiti. Mēs paši lapas neielādējam un robotu pārbaudes neapejam –
// ko Gemini nevar nolasīt, atzīmējam kā nepieejamu. Atradumu rādām tikai, ja tā URL ir starp tiešām nolasītajām
// lapām (urlContextMetadata) vai Google meklēšanas avotiem. Īpašnieku persondatus nerādām. „Nekas nav atrasts” ≠ „tīra vēsture”.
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
  /** lapas, ko Gemini tiešām mēģināja nolasīt (URL Context), ar statusu */
  sourcesRead?: { url: string; ok: boolean; status: string }[];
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

export const statVinUrl = (vin: string) => `https://stat.vin/cars/${vin}`;
/** bid.cars lotu lapa: prefikss 0- (IAAI) vai 1- (Copart); pēdējā daļa (nosaukums) var būt jebkāda. */
export const bidCarsUrl = (lot: string, vin: string) => `https://bid.cars/en/lot/${lot}/${vin}`;

const JSON_SHAPE = `{"vehicle":{"make":null,"model":null,"year":null,"fuel":null,"engine":null},
 "summary":"1–3 teikumi tikai par atrasto",
 "lots":[{"auction":"IAAI|Copart|cits","lot":"32636002"}],
 "findings":[{"type":"auction|damage|listing|mileage|recall|other","date":"YYYY-MM-DD vai null","title":"piem. IAAI Pittsburgh-North, lots 32636002","description":"ko avots saka: bojājumi, gaisa spilveni, dokuments, statuss","mileage_text":"kā avotā, piem. 3,661 mi","mileage_km":null,"price_text":"cena kā avotā vai null","sale_status":"sold|not_sold|unknown","source_name":"domēns","source_url":"pilna nolasītās lapas saite"}],
 "conflicts":["..."]}`;

const PROMPT = (vin: string, lang: string, urls: string[]) => `Tu esi lietotu auto vēstures pētnieks. Automašīnas VIN: ${vin}.
1) Nolasi šīs lapas (URL Context): ${urls.join(" , ")}
2) Meklē Google precīzu VIN (ar pēdiņām un bez), arī ar vārdiem copart, iaai, bid.cars, bidfax, auction.
3) Ja atrodi izsoles lotu numuru, nolasi arī bid.cars lotu lapu: https://bid.cars/en/lot/0-<lots>/${vin} (IAAI) vai https://bid.cars/en/lot/1-<lots>/${vin} (Copart).
Noteikumi:
- Izmanto TIKAI nolasīto lapu un meklēšanas saturu. Neizdomā faktus, cenas, datumus, nobraukumu vai bojājumus. Ja cena slēpta ("Hidden"), price_text = null.
- Atradums der tikai tad, ja avotā redzams TIEŠI šis VIN (visas 17 zīmes).
- Katram atradumam source_url = konkrētā lapa, kur fakts redzams.
- Katrs izsoles mēģinājums / avots = atsevišķs ieraksts. NESAPLUDINI avotus: ja tie atšķiras (pārdots/nepārdots, cena, datums), ieraksti abus un pretrunu ieliec "conflicts".
- Nerādi personu vārdus, adreses, tālruņus, e-pastus (uzņēmuma/apdrošinātāja nosaukums drīkst).
- Neraksti, ka auto ir "tīrs". Ja nekas nav atrasts, findings = [].
- Teksta lauki valodā: ${LANG_NAME[lang] ?? "latviešu"}.
Atbildi TIKAI ar JSON (bez \`\`\`):
${JSON_SHAPE}`;

type GeminiOut = {
  vehicle?: { make?: unknown; model?: unknown; year?: unknown; fuel?: unknown; engine?: unknown };
  summary?: unknown;
  lots?: { auction?: unknown; lot?: unknown }[];
  findings?: Record<string, unknown>[];
  conflicts?: unknown[];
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
const normUrl = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase();

/** Gemini grounding saites ir pāradresācijas (vertexaisearch…); īsto adresi nolasām no Location galvenes (lapu neatveram). */
async function resolveRedirect(uri: string): Promise<string> {
  // Drošība (audits 2026-12-13): HEAD tikai uz Google pāradresācijas serveri, nevis jebkuru adresi ar šo vārdu (SSRF)
  if (!/^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//.test(uri)) return uri;
  try {
    const r = await fetch(uri, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5000) });
    return r.headers.get("location") || uri;
  } catch {
    return uri;
  }
}

/** Modeļi pēc kārtas (Flash); ja viens atbild 429/404/400, mēģina nākamo. */
const vinModels = () =>
  (process.env.GEMINI_VIN_MODELS || "gemini-3.5-flash,gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);

type Call = { out: GeminiOut | null; read: { url: string; ok: boolean; status: string }[]; chunks: { url: string; title: string }[]; queries: string[] };

async function callGemini(vin: string, lang: string, urls: string[]): Promise<Call> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY nav iestatīta");
  let last = "";
  for (const model of vinModels()) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: PROMPT(vin, lang, urls) }] }],
        tools: [{ url_context: {} }, { google_search: {} }],
        generationConfig: { temperature: 0, maxOutputTokens: 4000 },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) {
      last = `Gemini ${model} ${res.status}: ${(await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 400)}`;
      console.error("vin-check:", last);
      if ([400, 404, 429].includes(res.status)) continue;
      break;
    }
    const data = (await res.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] };
        urlContextMetadata?: { urlMetadata?: { retrievedUrl?: string; urlRetrievalStatus?: string }[] };
        url_context_metadata?: { url_metadata?: { retrieved_url?: string; url_retrieval_status?: string }[] };
      }[];
    };
    const c = data.candidates?.[0];
    const text = c?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const meta = c?.urlContextMetadata?.urlMetadata ?? c?.url_context_metadata?.url_metadata?.map((m) => ({ retrievedUrl: m.retrieved_url, urlRetrievalStatus: m.url_retrieval_status })) ?? [];
    const read = meta
      .filter((m) => m.retrievedUrl)
      .map((m) => {
        const status = String(m.urlRetrievalStatus ?? "").replace(/^URL_RETRIEVAL_STATUS_/, "").toLowerCase();
        return { url: m.retrievedUrl!, ok: status === "success", status };
      });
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
    console.log("vin-check:", model, "read", JSON.stringify(read), "chunks", chunks.length, "findings", out?.findings?.length ?? "json?");
    return { out, read, chunks, queries: (c?.groundingMetadata?.webSearchQueries ?? []).slice(0, 10) };
  }
  throw new Error(last || "Gemini nav pieejams");
}

/** Atradumi tikai ar avotu, kas tiešām nolasīts (URL Context) vai atrasts Google meklēšanā. */
function verify(vin: string, out: GeminiOut | null, read: Call["read"], chunks: Call["chunks"]): VinFinding[] {
  const types = new Set(["listing", "auction", "damage", "mileage", "recall", "other"]);
  const okRead = read.filter((r) => r.ok);
  const res: VinFinding[] = [];
  for (const f of out?.findings ?? []) {
    const url = str(f.source_url, 500);
    if (!url) continue;
    const n = normUrl(url);
    const readHit = okRead.find((r) => normUrl(r.url) === n) ?? okRead.find((r) => host(r.url) === host(url) && (normUrl(r.url).includes(vin.toLowerCase()) || n.includes(vin.toLowerCase())));
    const chunkHit = chunks.find((c) => normUrl(c.url) === n) ?? chunks.find((c) => host(c.url) === host(url));
    if (!readHit && !chunkHit) continue; // avots nav ne nolasīts, ne meklēšanā – izdomāts, nerādām
    const finalUrl = readHit?.url ?? (chunkHit && !/grounding-api-redirect/.test(chunkHit.url) ? chunkHit.url : url);
    const type = String(f.type ?? "other");
    const status = String(f.sale_status ?? "");
    const mileText = str(f.mileage_text, 40);
    const desc = [str(f.description, 600), status === "sold" ? "pārdots / sold" : status === "not_sold" ? "nepārdots / not sold" : null, mileText ? `odo: ${mileText}` : null].filter(Boolean).join(" · ");
    res.push({
      type: (types.has(type) ? type : "other") as VinFinding["type"],
      date: str(f.date, 10)?.match(/^\d{4}(-\d{2}(-\d{2})?)?$/) ? str(f.date, 10) : null,
      title: str(f.title, 160) ?? host(finalUrl),
      description: desc,
      mileageKm: int(f.mileage_km, 0, 2_000_000),
      priceEur: null,
      priceText: str(f.price_text, 40),
      country: null,
      sourceName: str(f.source_name, 80) ?? host(finalUrl),
      sourceUrl: finalUrl,
      // nolasīta lapa ar VIN adresē / nolasīta lapa / tikai meklēšanas avots
      confidence: readHit && finalUrl.toUpperCase().includes(vin) ? "high" : readHit ? "medium" : "low",
    });
  }
  return res.slice(0, 20);
}

/** Pilna pārbaude (bez keša). */
export async function runVinCheck(vin: string, lang: string): Promise<VinReport> {
  const warnings: string[] = [];
  if (!vinCheckDigitOk(vin)) warnings.push("check_digit");
  const own = await ownHistory(vin);
  let error: string | undefined;
  let calls: Call[] = [];
  try {
    const first = await callGemini(vin, lang, [statVinUrl(vin)]);
    calls = [first];
    // lots atrasts, bet neviena bid.cars lapa nav nolasīta → otrs izsaukums ar bid.cars saiti
    const lots = (first.out?.lots ?? [])
      .map((l) => ({ lot: String(l.lot ?? "").replace(/\D/g, ""), auction: String(l.auction ?? "").toLowerCase() }))
      .filter((l) => l.lot.length >= 6 && l.lot.length <= 10);
    const bidRead = first.read.some((r) => r.ok && host(r.url) === "bid.cars");
    if (lots.length && !bidRead) {
      const urls = lots.slice(0, 2).map((l) => bidCarsUrl(`${l.auction.includes("copart") ? 1 : 0}-${l.lot}`, vin));
      calls.push(await callGemini(vin, lang, [statVinUrl(vin), ...urls]).catch((e) => {
        console.error("vin-check 2:", e instanceof Error ? e.message.slice(0, 200) : e);
        return { out: null, read: [], chunks: [], queries: [] };
      }));
    }
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 300) : String(e);
  }
  // pēdējais izsaukums ar atradumiem ir pilnīgākais; avotus apvienojam
  const best = [...calls].reverse().find((c) => (c.out?.findings?.length ?? 0) > 0) ?? calls[calls.length - 1];
  const read = calls.flatMap((c) => c.read).filter((r, i, a) => a.findIndex((x) => x.url === r.url && x.ok === r.ok) === i);
  const chunks = calls.flatMap((c) => c.chunks);
  const findings = best ? verify(vin, best.out, read, chunks) : [];
  if ((best?.out?.findings?.length ?? 0) > findings.length) warnings.push("dropped_unverified");
  const v = best?.out?.vehicle;
  let vehicle: VinReport["vehicle"] = findings.length
    ? { make: str(v?.make, 40), model: str(v?.model, 60), year: int(v?.year, 1950, 2030), fuel: str(v?.fuel, 30), engine: str(v?.engine, 40) }
    : { make: null, model: null, year: null, fuel: null, engine: null };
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
    vinMasked: maskVin(vin),
    checkedAt: new Date().toISOString(),
    lang,
    summary: findings.length ? str(best?.out?.summary, 600) ?? "" : "",
    vehicle,
    own,
    findings,
    sourcesChecked: chunks
      .filter((c) => !/grounding-api-redirect/.test(c.url))
      .map((c) => ({ domain: host(c.url) || c.title, url: c.url, vinInUrl: c.url.toUpperCase().includes(vin) }))
      .filter((s, i, a) => a.findIndex((x) => x.url === s.url) === i),
    sourcesRead: read,
    sourcesUnavailable: read.filter((r) => !r.ok && !read.some((x) => x.ok && x.url === r.url)).map((r) => ({ domain: host(r.url), reason: r.status })),
    conflicts: findings.length ? (best?.out?.conflicts ?? []).map((c) => str(c, 300)).filter((c): c is string => Boolean(c)).slice(0, 6) : [],
    queries: calls.flatMap((c) => c.queries),
    warnings,
    error,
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
