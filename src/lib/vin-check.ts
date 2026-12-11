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

async function geminiSearch(vin: string, lang: string): Promise<{ out: GeminiOut | null; chunks: { url: string; title: string }[]; queries: string[] }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY nav iestatīta");
  const model = process.env.GEMINI_VIN_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: PROMPT(vin, lang) }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0, maxOutputTokens: 2500 },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const data = (await res.json()) as {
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
  try {
    const { out, chunks, queries: q } = await geminiSearch(vin, lang);
    queries = q;
    findings = verifyFindings(vin, out, chunks);
    sourcesChecked = chunks
      .filter((c) => !/grounding-api-redirect/.test(c.url))
      .map((c) => ({ domain: host(c.url) || c.title, url: c.url, vinInUrl: c.url.toUpperCase().includes(vin) }))
      .filter((s, i, a) => a.findIndex((x) => x.url === s.url) === i);
    summary = findings.length ? str(out?.summary, 600) ?? "" : "";
    if (findings.length) {
      vehicle = {
        make: str(out?.vehicle?.make, 40), model: str(out?.vehicle?.model, 60), year: int(out?.vehicle?.year, 1950, 2030),
        fuel: str(out?.vehicle?.fuel, 30), engine: str(out?.vehicle?.engine, 40),
      };
    }
    if ((out?.findings?.length ?? 0) > findings.length) warnings.push("dropped_unverified");
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 200) : String(e);
    console.error("vin-check:", error);
  }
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
    vinMasked: maskVin(vin), checkedAt: new Date().toISOString(), lang, summary, vehicle, own, findings, sourcesChecked, queries, warnings, error,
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
