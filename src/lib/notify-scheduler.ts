// Stundas paziņojumu kārta servera fonā (2026-11-29). Agrāk to izsauca GitHub Actions (/api/cron/notify),
// bet pēc drošības audita maršruts produkcijā bez CRON_SECRET ir aizvērts, un ārējs izsaukums nav vajadzīgs:
// serveris strādā nepārtraukti (sludinājumu ievākšana), tāpēc kārtu palaiž pats.
// Vairākas servera kopijas (piem. izvietošanas brīdī) kārtu nepalaiž divreiz: uzvar tā, kas pirmā atjauno
// crawl_state rindu "notify" (ne biežāk kā reizi NOTIFY_EVERY_MIN minūtēs).
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { importSsRss } from "./importers/ss-rss";
import { ssCrawlerEnabled } from "./importers/ss-scheduler";
import { ensureDailySnapshot } from "./market";
import { runNotifications } from "./notify";
import { ensureArticles } from "./month-movers";
import { indexNow } from "./indexnow";

const NOTIFY_EVERY_MIN = 55;

/** Viena kārta: ss.com RSS (tikai, ja sarakstu ievākšana izslēgta), dienas tirgus momentuzņēmums, paziņojumi. */
export async function runCronRound() {
  let imported: unknown = ssCrawlerEnabled() ? "ss.com sarakstu ievākšana darbojas fonā" : "off";
  if (!ssCrawlerEnabled() && process.env.EXTERNAL_IMPORT !== "off") {
    try {
      imported = await importSsRss();
      console.log("ss.com RSS imports:", JSON.stringify(imported));
    } catch (err) {
      imported = "failed";
      console.error("ss.com RSS imports neizdevās:", err);
    }
  }
  const snapshot = await ensureDailySnapshot().catch((e) => (console.error("Tirgus momentuzņēmums neizdevās:", e), "failed"));
  const result = await runNotifications();
  console.log("Paziņojumu kārta:", JSON.stringify(result));
  // mēneša „kāpumi un kritumi” raksti (≈45 s katrs): tekošais mēnesis reizi dienā, beigušais – galīgais vienreiz
  const article = await ensureArticles().catch((e) => (console.error("Mēneša raksts neizdevās:", e), "failed"));
  if (article && article !== "failed") {
    console.log("Mēneša raksts:", JSON.stringify(article));
    indexNow(Object.keys(article).flatMap((ym) => ["", "/en", "/ru", "/lt"].map((l) => `${l}/parskati/${ym}`)));
  }
  return { imported, snapshot, ...result };
}

/** true, ja šī servera kopija drīkst palaist kārtu tagad (atomāri atzīmē laiku datubāzē). */
async function claimRound(): Promise<boolean> {
  const r = await db.execute(sql`
    insert into crawl_state (name, last_quick_at) values ('notify', now())
    on conflict (name) do update set last_quick_at = now()
      where crawl_state.last_quick_at is null or crawl_state.last_quick_at < now() - make_interval(mins => ${NOTIFY_EVERY_MIN}::int)
    returning name`);
  return r.rows.length > 0;
}

let running = false;

/** Palaiž fona cilpu (tikai produkcijā; izslēdzama ar NOTIFY_LOOP=off). Pārbauda ik 10 min, kārta – reizi stundā. */
export function startNotifyLoop() {
  if (process.env.NOTIFY_LOOP === "off" || process.env.NODE_ENV !== "production") return;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      if (!(await claimRound())) return;
      const res = await runCronRound();
      await db.execute(sql`update crawl_state set last_result = ${JSON.stringify(res)}::jsonb where name = 'notify'`).catch(() => {});
    } catch (err) {
      console.error("Paziņojumu kārta neizdevās:", err);
    } finally {
      running = false;
    }
  };
  setTimeout(() => { void tick(); setInterval(() => void tick(), 10 * 60_000); }, 3 * 60_000);
  // mēneša raksti arī ~5 min pēc starta (pēc izvietošanas nav jāgaida stundas kārta; ensureArticles pats pārbauda, vai vajag)
  setTimeout(() => {
    ensureArticles()
      .then((a) => { if (a) { console.log("Mēneša raksts (starts):", JSON.stringify(a)); indexNow(Object.keys(a).flatMap((ym) => ["", "/en", "/ru", "/lt"].map((l) => `${l}/parskati/${ym}`))); } })
      .catch((e) => console.error("Mēneša raksts neizdevās:", e));
  }, 5 * 60_000);
  console.log("Paziņojumu kārta: fona cilpa reģistrēta");
}
