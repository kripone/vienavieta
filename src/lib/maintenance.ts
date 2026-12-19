// Vienreizēja datubāzes tīrīšana naktī (2026-12-19): VACUUM FULL pārraksta `listings` bez veco ierakstu atliekām,
// lai tabula (~500 MB, no tiem ~170 MB aktīvie) labāk sader 1 GB DB atmiņā. Uz dažām minūtēm bloķē tabulu.
// Laiks: vides mainīgais VACUUM_FULL_AT (ISO, piem. 2026-12-20T00:00:00Z); izpildās vienreiz (crawl_state rinda).
import { pool } from "@/db";

const TABLES = ["listings", "price_history"];

export function scheduleVacuumFull() {
  const at = Date.parse(process.env.VACUUM_FULL_AT ?? "");
  if (!Number.isFinite(at)) return;
  const key = `maint:vacuum-full:${process.env.VACUUM_FULL_AT}`;
  const run = async () => {
    const c = await pool.connect();
    try {
      const done = await c.query("select 1 from crawl_state where name = $1", [key]);
      if (done.rowCount) return;
      await c.query("insert into crawl_state (name, last_full_at) values ($1, now()) on conflict do nothing", [key]);
      await c.query("set statement_timeout = 0");
      await c.query("set lock_timeout = '60s'");
      for (const t of TABLES) {
        const before = await c.query("select pg_size_pretty(pg_total_relation_size($1::regclass)) s", [t]);
        const t0 = Date.now();
        await c.query(`vacuum (full, analyze) ${t}`);
        const after = await c.query("select pg_size_pretty(pg_total_relation_size($1::regclass)) s", [t]);
        console.log(`[apkope] VACUUM FULL ${t}: ${before.rows[0].s} → ${after.rows[0].s}, ${Math.round((Date.now() - t0) / 1000)} s`);
      }
    } catch (e) {
      console.error("[apkope] VACUUM FULL neizdevās:", e);
    } finally {
      await c.query("reset statement_timeout; reset lock_timeout").catch(() => {});
      c.release();
    }
  };
  const wait = at - Date.now();
  if (wait < -6 * 3600_000) return; // laiks sen pagājis
  setTimeout(() => void run(), Math.max(wait, 60_000)).unref?.();
  console.log("[apkope] VACUUM FULL ieplānots:", new Date(Math.max(at, Date.now() + 60_000)).toISOString());
}

// Vienreiz (2026-12-19): autoplius sludinājumi, kuru galerija ir vecāka par saraksta sīktēlu (pārdevējs pārlicis bildes,
// vecās adreses atdod 410) → detaļu lapu atver vēlreiz. Turpmāk to dara saraksta ievākšana, kad mainās sīktēls.
export async function reopenStaleApPhotos() {
  const key = "maint:ap-stale-photos:2026-12-19";
  try {
    const done = await pool.query("select 1 from crawl_state where name = $1", [key]);
    if (done.rowCount) return;
    await pool.query("insert into crawl_state (name, last_full_at) values ($1, now()) on conflict do nothing", [key]);
    const r = await pool.query(`
      update listings l set detail_checked_at = null
      where l.source = 'autoplius.lt' and l.status = 'active' and cardinality(l.remote_photos) > 0
        and substring(l.external_thumb_url from 'ann_[0-9]+_([0-9]+)')::bigint >
            (select max(substring(p from 'ann_[0-9]+_([0-9]+)')::bigint) from unnest(l.remote_photos) p) + 50`);
    console.log(`[apkope] autoplius novecojušas galerijas atvērs vēlreiz: ${r.rowCount}`);
  } catch (e) {
    console.error("[apkope] autoplius galeriju pārbaude neizdevās:", e);
  }
}

// Vienreiz (2026-12-19): autoplius elektroauto akumulators no sludinājuma adreses („…-100-kwh-…”), lai WLTP versiju
// var noteikt uzreiz; virsrakstu ar kWh atjauno saraksta pilnā kārta.
export async function apBatteryFromUrl() {
  const key = "maint:ap-battery-url:2026-12-19";
  try {
    const done = await pool.query("select 1 from crawl_state where name = $1", [key]);
    if (done.rowCount) return;
    await pool.query("insert into crawl_state (name, last_full_at) values ($1, now()) on conflict do nothing", [key]);
    const r = await pool.query(`
      update listings set battery_kwh = round((m[1] || coalesce('.' || m[2], ''))::numeric)::smallint
      from (select id, regexp_match(external_url, '-([0-9]{2,3})(?:-([0-9]))?-kwh-') m from listings
            where source = 'autoplius.lt' and fuel = 'Elektro' and battery_kwh is null and external_url ~ '-kwh-') x
      where listings.id = x.id and x.m is not null and (x.m[1])::int between 15 and 220`);
    console.log(`[apkope] autoplius akumulators no adreses: ${r.rowCount}`);
  } catch (e) {
    console.error("[apkope] autoplius akumulators neizdevās:", e);
  }
}
