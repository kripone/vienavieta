import { sql } from "drizzle-orm";
import { db } from "@/db";
import { clientIp, overLimit } from "@/lib/client-ip";

const clean = (v: unknown, max = 60) => (typeof v === "string" ? v.replace(/[^\w\-./]/g, "").slice(0, max) : "");
function sourceOf(ref: string, utm: string): string {
  if (utm) return utm;
  if (!ref) return "direct";
  if (/google\./.test(ref)) return "google";
  if (/facebook\.|fb\./.test(ref)) return "facebook";
  if (/tiktok\./.test(ref)) return "tiktok";
  if (/instagram\./.test(ref)) return "instagram";
  if (/bing\./.test(ref)) return "bing";
  return ref.slice(0, 60);
}
export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (/bot|crawl|spider|preview/i.test(ua)) return new Response(null, { status: 204 });
  // Drošība (audits 2026-12-13): pārlūks sūta vienu ziņu sesijā; bez limita jebkurš varēja ar DB rakstiem
  // piepildīt visits_daily ar patvaļīgām rindām (avots/kampaņa/ceļš). Virs limita klusi ignorējam.
  if (overLimit("visit", clientIp(req.headers), 20, 3_600_000)) return new Response(null, { status: 204 });
  const text = await req.text().catch(() => "");
  if (text.length > 2000) return new Response(null, { status: 204 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(text) ?? {}; } catch {}
  const source = sourceOf(clean(b.ref, 80), clean(b.utm_source));
  const medium = clean(b.utm_medium);
  const campaign = clean(b.utm_campaign);
  const path = clean(b.path, 120) || "/";
  await db.execute(sql`
    insert into visits_daily (day, source, medium, campaign, path, count)
    values (current_date, ${source}, ${medium}, ${campaign}, ${path}, 1)
    on conflict (day, source, medium, campaign, path) do update set count = visits_daily.count + 1`).catch(() => {});
  return new Response(null, { status: 204 });
}
