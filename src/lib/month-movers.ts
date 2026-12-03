// Mēneša kāpumi un kritumi rakstam /parskati/<YYYY-MM> (lietotājs 2026-12-02).
//
// Kā salīdzinām (lai skaitļi būtu godīgi un citējami):
// - Katram sludinājumam atjaunojam cenu divos brīžos – mēneša sākumā un beigās (tekošajam mēnesim – šodien) – no price_history
//   (cena tajā brīdī), un ņemam tikai tos, kas tajā brīdī bija pieejami (pievienoti agrāk, toreiz vēl nebija noņemti).
// - Salīdzinām viendabīgas grupas: auto – tas pats modelis, tas pats izlaiduma gads, tas pats avots; dzīvokļi – tā pati vieta
//   (apkaime/pilsēta), tas pats istabu skaits, tas pats avots (€/m²). Tā rezultātu nemaina tas, ka tirgū ienāk citādāki
//   auto vai pievienojas jauns portāls (vienkārša „mediāna pret mediānu” novembrī rādīja VW Golf +19 % divās nedēļās).
// - Modeļa / reģiona izmaiņa = grupu izmaiņu vidējais, svērts ar sludinājumu skaitu grupā.
// Tās ir sludinājumu (piedāvājuma) cenas, ne darījumu cenas.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { cached } from "./search";
import { groupPrimaryAs } from "./dedupe";

/** Grupā (modelis+gads+avots / vieta+istabas+avots) abos brīžos jābūt vismaz tik sludinājumiem. */
export const MOVERS_STRATUM_MIN = 3;
/** Modelim / reģionam salīdzināmo sludinājumu kopā, lai to rādītu kāpumu/kritumu sarakstā. */
// dzīvokļiem 80/60: novembrī vietas ar 40–50 salīdzināmiem rādīja troksni (Jēkabpils +14,8 %, Ventspils īre −15 %)
export const MOVERS_MIN_N = { car: 100, flat: 80, rent: 60 } as const;
/** Aprēķina versija: mainot sliekšņus/metodi, palielini – beigušā mēneša raksts tiek pārrēķināts. */
export const ARTICLE_V = 2;
/** Izmaiņas virs šī (%) uzskatām par datu troksni un nerādām. */
export const MOVERS_MAX_PCT = 15;

export type Mover = { key: string; make?: string; model?: string; region?: string; pct: number; n: number };
export type Index = { pct: number; n: number } | null;

type Stratum = { kind: "car" | "flat" | "rent"; g1: string; g2: string; g3: string; s: string; pa: number; pb: number; na: number; nb: number };

export type Period = { from: string; to: string; partial: boolean; v?: number };
export type Article = MonthMovers & { period: Period };

/**
 * Mēneša `ym` raksta dati no tabulas month_articles (lapa pati neskaita, ~45 s). Rindu uztur ensureArticles fona kārtā:
 * tekošajam mēnesim – „no mēneša sākuma līdz šodienai” (partial, atjauno reizi dienā), beigušajam – galīgais.
 */
export async function monthMovers(ym: string): Promise<Article | null> {
  return cached(`movers4:${ym}`, async () => {
    const r = await db.execute<{ data: Article }>(sql`select data from month_articles where ym = ${ym}`);
    const a = r.rows[0]?.data;
    return a?.period ? a : null;
  });
}

/** Pirmās dienas pusnakts pēc datu sākuma (ievākšana sākās 2026-11-06): agrāk salīdzināt nav ar ko. */
async function dataStart(): Promise<Date | null> {
  const r = await db.execute<{ d: string | null }>(sql`select min(created_at)::text d from listings where source <> 'own'`);
  if (!r.rows[0]?.d) return null;
  const d = new Date(r.rows[0].d);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
}

/**
 * Stundas fona kārtā: (1) beigušajam mēnesim galīgais raksts (ja nav vai ir tikai daļējs); (2) tekošajam – daļējais,
 * ja nav vai vecāks par 20 h. Mēneša sākums nevar būt agrāk par datu sākumu (novembrim 7.11.).
 */
export async function ensureArticles(now = new Date()) {
  const start = await dataStart();
  if (!start) return null;
  const done: Record<string, unknown> = {};
  const curFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prevFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const save = async (ym: string, from: Date, to: Date, partial: boolean) => {
    const a = from < start ? start : from;
    if (to.getTime() - a.getTime() < 20 * 3600_000) return; // mazāk par dienu – nav ko rakstīt
    const data = await comparePoints(a, to);
    if (!data) return;
    const article: Article = { ...data, period: { from: a.toISOString(), to: to.toISOString(), partial, v: ARTICLE_V } };
    await db.execute(sql`insert into month_articles (ym, data) values (${ym}, ${JSON.stringify(article)}::jsonb)
      on conflict (ym) do update set data = excluded.data, created_at = now()`);
    done[ym] = { partial, carIndex: data.carIndex?.pct, flatIndex: data.flatIndex?.pct };
  };
  const rows = (await db.execute<{ ym: string; partial: boolean | null; v: number | null; age: number }>(sql`
    select ym, (data->'period'->>'partial')::boolean partial, (data->'period'->>'v')::int v, extract(epoch from now() - created_at)::float8 age
    from month_articles where ym in (${prevFrom.toISOString().slice(0, 7)}, ${curFrom.toISOString().slice(0, 7)})`)).rows;
  const prevYm = prevFrom.toISOString().slice(0, 7), curYm = curFrom.toISOString().slice(0, 7);
  const prev = rows.find((r) => r.ym === prevYm), cur = rows.find((r) => r.ym === curYm);
  if (curFrom > start && (!prev || prev.partial !== false || prev.v !== ARTICLE_V)) await save(prevYm, prevFrom, curFrom, false);
  if (!cur || cur.age > 20 * 3600 || cur.v !== ARTICLE_V) await save(curYm, curFrom, now, true);
  return Object.keys(done).length ? done : null;
}

/** Salīdzina tirgu brīdī `a` un `b` (mēneša sākumā un beigās vai jebkurus divus brīžus). */
export async function comparePoints(a: Date, b: Date) {
  const primary = groupPrimaryAs("l");
  const at = (d: Date) => d.toISOString();
  // brīdī `a` jau jāvāc dati (citādi visa „izmaiņa” būtu tikai sludinājumu ienākšana)
  const start = await dataStart();
  if (!start || a < start) return null;

  const strata = (await db.execute<Stratum>(sql`
    with pts(at, per) as (values (${at(a)}::timestamptz, 'a'), (${at(b)}::timestamptz, 'b')),
    act as (
      select pts.per, l.kind, l.vehicle_class, l.make_id, l.model_id, l.year, l.source::text src, l.property_type, l.deal,
        l.area_m2, l.place_id, l.rooms,
        coalesce(
          (select h.price from price_history h where h.listing_id = l.id and h.changed_at <= pts.at order by h.changed_at desc limit 1),
          (select h.price from price_history h where h.listing_id = l.id order by h.changed_at asc limit 1),
          l.price) price
      from listings l cross join pts
      where l.created_at <= pts.at and (l.status = 'active' or (l.status = 'deleted' and l.updated_at > pts.at)) and ${primary}
        and ((l.kind = 'vehicle' and l.vehicle_class = 'car' and l.make_id is not null and l.model_id is not null and l.year is not null)
          or (l.kind = 'property' and l.property_type = 'Dzīvoklis' and l.area_m2 > 10 and l.place_id is not null and l.deal in ('sell', 'rent')))),
    g as (
      select case when kind = 'vehicle' then 'car' when deal = 'sell' then 'flat' else 'rent' end kind,
        case when kind = 'vehicle' then make_id::text else (select region_id::text from places where id = place_id) end g1,
        case when kind = 'vehicle' then model_id::text else place_id::text end g2,
        case when kind = 'vehicle' then year::text else coalesce(least(rooms, 4)::text, '?') end g3,
        src s, per,
        percentile_cont(0.5) within group (order by case when kind = 'property' and deal = 'sell' then price::float8 / area_m2 else price end) med,
        count(*) n
      from act where price > case when kind = 'vehicle' then 300 when deal = 'sell' then 3000 else 50 end
      group by 1, 2, 3, 4, 5, 6)
    select x.kind, x.g1, x.g2, x.g3, x.s, x.med::float8 pa, y.med::float8 pb, x.n::int na, y.n::int nb
    from g x join g y on (x.kind, x.g1, x.g2, x.g3, x.s) = (y.kind, y.g1, y.g2, y.g3, y.s) and x.per = 'a' and y.per = 'b'
    where x.n >= ${MOVERS_STRATUM_MIN}::int and y.n >= ${MOVERS_STRATUM_MIN}::int and x.med > 0`)).rows;
  if (!strata.length) return null;

  const [makes, models, regions] = await Promise.all([
    db.execute<{ id: number; name: string }>(sql`select id, name from makes`),
    db.execute<{ id: number; name: string }>(sql`select id, name from models`),
    db.execute<{ id: number; name: string }>(sql`select id, name from regions`),
  ]);
  const mk = new Map(makes.rows.map((r) => [String(r.id), r.name]));
  const md = new Map(models.rows.map((r) => [String(r.id), r.name]));
  const rg = new Map(regions.rows.map((r) => [String(r.id), r.name]));

  /**
   * Grupu apvienojums: izmaiņa = grupu izmaiņu svērtā mediāna (svars min(na, nb)) – viena maza grupa ar kļūdainu
   * platību vai drukas kļūdu cenā (novembra testā Liepāja +853 %) rezultātu nesagroza; n = salīdzināto sludinājumu skaits.
   */
  const combine = (list: Stratum[]) => {
    const items = list.map((s) => ({ p: ((s.pb - s.pa) / s.pa) * 100, w: Math.min(s.na, s.nb) })).sort((x, y) => x.p - y.p);
    const total = items.reduce((a, x) => a + x.w, 0);
    if (!total) return null;
    let acc = 0;
    for (const x of items) { acc += x.w; if (acc >= total / 2) return { pct: x.p, n: total }; }
    return null;
  };
  const groupBy = (kind: Stratum["kind"], key: (s: Stratum) => string) => {
    const m = new Map<string, Stratum[]>();
    for (const s of strata) if (s.kind === kind) m.set(key(s), [...(m.get(key(s)) ?? []), s]);
    return m;
  };
  const index = (kind: Stratum["kind"]): Index => {
    const c = combine(strata.filter((s) => s.kind === kind));
    return c && c.n >= 50 ? { pct: c.pct, n: c.n } : null;
  };

  const carModels: Mover[] = [];
  for (const [key, list] of groupBy("car", (s) => `${s.g1}:${s.g2}`)) {
    const c = combine(list);
    const [makeId, modelId] = key.split(":");
    const make = mk.get(makeId), model = md.get(modelId);
    if (c && make && model && c.n >= MOVERS_MIN_N.car && Math.abs(c.pct) <= MOVERS_MAX_PCT)
      carModels.push({ key, make, model, pct: c.pct, n: c.n });
  }
  const regionsOf = (kind: "flat" | "rent", min: number): Mover[] => {
    const out: Mover[] = [];
    for (const [key, list] of groupBy(kind, (s) => s.g1)) {
      const c = combine(list), region = rg.get(key);
      if (c && region && c.n >= min && Math.abs(c.pct) <= MOVERS_MAX_PCT)
        out.push({ key, region, pct: c.pct, n: c.n });
    }
    return out.sort((x, y) => y.n - x.n);
  };

  // mēneša notikumi: jauni un noņemti sludinājumi, cenu samazinājumi un paaugstinājumi (izmaiņas ≥1 %)
  const ev = (await db.execute<{ added: string; removed: string; cuts: string; raises: string }>(sql`
    with ch as (
      select h.price, lag(h.price) over (partition by h.listing_id order by h.changed_at) prev, h.changed_at from price_history h)
    select
      (select count(*) from listings l where l.created_at >= ${at(a)}::timestamptz and l.created_at < ${at(b)}::timestamptz and l.source <> 'own' and ${primary}) added,
      (select count(*) from listings l where l.status = 'deleted' and l.updated_at >= ${at(a)}::timestamptz and l.updated_at < ${at(b)}::timestamptz and ${primary}) removed,
      (select count(*) from ch where prev is not null and price < prev * 0.99 and changed_at >= ${at(a)}::timestamptz and changed_at < ${at(b)}::timestamptz) cuts,
      (select count(*) from ch where prev is not null and price > prev * 1.01 and changed_at >= ${at(a)}::timestamptz and changed_at < ${at(b)}::timestamptz) raises`)).rows[0];

  const byPct = [...carModels].sort((x, y) => y.pct - x.pct);
  return {
    carIndex: index("car"),
    flatIndex: index("flat"),
    rentIndex: index("rent"),
    carUp: byPct.filter((x) => x.pct >= 0.5).slice(0, 6),
    carDown: byPct.filter((x) => x.pct <= -0.5).reverse().slice(0, 6),
    flatRegions: regionsOf("flat", MOVERS_MIN_N.flat).slice(0, 12),
    rentRegions: regionsOf("rent", MOVERS_MIN_N.rent).slice(0, 8),
    events: { added: Number(ev?.added ?? 0), removed: Number(ev?.removed ?? 0), cuts: Number(ev?.cuts ?? 0), raises: Number(ev?.raises ?? 0) },
  };
}

export type MonthMovers = NonNullable<Awaited<ReturnType<typeof comparePoints>>>;

/** Procenti ar zīmi: „+1,2 %”, „−0,8 %” (EN ar punktu); |p| < 0,05 → „0,0 %”. */
export function fmtPct(p: number, locale: string) {
  const v = Math.abs(p).toFixed(1);
  const num = locale === "en" ? v : v.replace(".", ",");
  return `${p >= 0.05 ? "+" : p <= -0.05 ? "−" : ""}${num} %`;
}
