// Rīta kopsavilkums Telegramā administratoram: cik sludinājumu katrs avots ievācis pēdējās 24h,
// aktīvo skaits, pēdējo crawl kārtu laiki un kļūdas. Palaiž GitHub Actions (sk. .github/workflows/digest.yml).
// Env: DATABASE_URL (ārējā virkne), TELEGRAM_BOT_TOKEN, ADMIN_TG_CHAT (čata id, kam sūtīt).
import { count, sql } from "drizzle-orm";
import { db, schema } from "../src/db";

const { listings, crawlState } = schema;

const SOURCES = ["ss.com", "city24.lv", "autoplius.lt", "zip.lv", "pp.lv"] as const;

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.ADMIN_TG_CHAT;
  if (!token || !chat) throw new Error("Vajag TELEGRAM_BOT_TOKEN un ADMIN_TG_CHAT");

  const since = new Date(Date.now() - 24 * 3600_000);
  const lines: string[] = [];
  let newTotal = 0;

  for (const src of SOURCES) {
    const [fresh] = await db.select({ c: count() }).from(listings).where(sql`${listings.source} = ${src} AND ${listings.createdAt} >= ${since}`);
    const [active] = await db.select({ c: count() }).from(listings).where(sql`${listings.source} = ${src} AND ${listings.status} = 'active'`);
    newTotal += fresh.c;
    lines.push(`• ${src}: <b>+${fresh.c}</b> (aktīvi ${active.c})`);
  }

  // crawl kārtu laiki un kļūdas (autoplius/city24 skrien no lokālā datora — tā uzreiz redzams, vai dzīvi).
  // Izslēdzam vienreizējos darbu marķierus (backfill:/recrawl:/seed:) — tie nav periodiski crawleri.
  const states = (await db.select().from(crawlState).orderBy(crawlState.name))
    .filter((s) => !/^(backfill|recrawl|seed):/.test(s.name));
  const fmt = (d: Date | null) => (d ? d.toISOString().slice(5, 16).replace("T", " ") + "Z" : "—");
  const crawls: string[] = [];
  const problems: string[] = [];
  for (const s of states) {
    const errs = (s.lastResult as { errors?: string[]; errorCount?: number } | null)?.errors?.length ?? 0;
    crawls.push(`• ${s.name}: quick ${fmt(s.lastQuickAt)}, full ${fmt(s.lastFullAt)}${errs ? ` (${errs} kļūdas)` : ""}`);
    const tooOld = (d: Date | null, h: number) => !d || Date.now() - d.getTime() > h * 3600_000;
    // quick kārtai jāskrien biežāk kā reizi 2h; full — reizi 36h
    if (tooOld(s.lastQuickAt, 2) && tooOld(s.lastFullAt, 36)) problems.push(`⚠️ ${s.name}: nekas nav skrējis >2h`);
    else if (errs) problems.push(`⚠️ ${s.name}: pēdējā kārta ar ${errs} kļūdām`);
  }

  // AI meklētāja lietojums vakar (Rīgas laika diena)
  const yDay = new Date(Date.now() - 24 * 3600_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Riga" });
  const [usage] = await db.select().from(schema.aiUsageDaily).where(sql`${schema.aiUsageDaily.day} = ${yDay}`);
  const aiLine = `🤖 AI meklētājs vakar: <b>${usage?.requests ?? 0}</b> pieprasījumi (t.sk. ${usage?.transcribes ?? 0} balss)`;

  // detaļu (aprīkojuma/ērtību) nolasīšanas progress pa avotiem
  const detailLines: string[] = [];
  for (const src of ["autoplius.lt", "city24.lv", "ss.com"] as const) {
    const [done] = await db.select({ c: count() }).from(listings).where(sql`${listings.source} = ${src} AND ${listings.status} = 'active' AND ${listings.detailCheckedAt} IS NOT NULL`);
    const [total] = await db.select({ c: count() }).from(listings).where(sql`${listings.source} = ${src} AND ${listings.status} = 'active'`);
    if (total.c > 0) detailLines.push(`• ${src}: <b>${done.c}</b> / ${total.c} (${Math.round((done.c / total.c) * 100)}%)`);
  }

  // datubāzes izmērs pret Render disku (render.yaml diskSizeGB). 27.11 disks pilns → atkopšanas režīms;
  // brīdinām laikus (WAL un pagaidu faili aizņem vēl papildus datiem)
  const DISK_GB = 5;
  const sizeRes = await db.execute<{ b: string }>(sql`select pg_database_size(current_database())::text b`);
  const dbBytes = Number(sizeRes.rows[0]?.b ?? 0);
  const dbPct = Math.round((dbBytes / (DISK_GB * 1024 ** 3)) * 100);
  const diskLine = `💾 Datubāze: <b>${Math.round(dbBytes / 1024 ** 2)} MB</b> no ${DISK_GB} GB (${dbPct}%)`;
  if (dbPct >= 60) problems.push(`⚠️ Datubāze aizņem ${dbPct}% diska – jāpalielina disks Render vai jāiztīra (page_cache, vzd_deals)`);

  const date = new Date().toLocaleDateString("lv-LV", { day: "numeric", month: "long", timeZone: "Europe/Riga" });
  const msg = [
    `🌅 <b>VienāVietā rīts — ${date}</b>`,
    `Jauni pēdējās 24h: <b>${newTotal}</b>`,
    "",
    ...lines,
    "",
    aiLine,
    diskLine,
    "",
    "🔎 Detaļu nolasīšana:",
    ...detailLines,
    "",
    "🕷 Crawl kārtas:",
    ...crawls,
    ...(problems.length ? ["", ...problems] : ["", "✅ Viss kārtās skrien regulāri"]),
  ].join("\n");

  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: msg.slice(0, 4000), parse_mode: "HTML", disable_web_page_preview: true }),
  });
  const d = (await r.json()) as { ok: boolean; description?: string };
  if (!d.ok) throw new Error(`Telegram: ${d.description}`);
  console.log("kopsavilkums nosūtīts:", newTotal, "jauni");
}
main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
