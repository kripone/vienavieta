// Mēneša kāpumu un kritumu raksts pārskata lapā (/parskati/<YYYY-MM>). Teksts tikai no mūsu skaitļiem (src/lib/month-movers.ts),
// 4 valodās caur t(); neko neizdomājam. Rāda tikai beigušamies mēnesim, kam ir iepriekšējā mēneša dati.
import { getT } from "@/i18n/server";
import { formatNumber } from "@/lib/format";
import { regionName } from "@/lib/seo";
import { trTitle } from "@/i18n/content";
import { fmtPct, type MonthMovers, type Mover } from "@/lib/month-movers";

type T = Awaited<ReturnType<typeof getT>>;

/** „+1,2 %” vai „bez būtiskām izmaiņām” (|p| < 0,5 %). */
function change(p: number, t: T["t"], locale: string) {
  return Math.abs(p) < 0.5 ? t("bez būtiskām izmaiņām") : fmtPct(p, locale);
}

/** Virsraksts un rindkopas (arī metadatiem). */
export function moversText(mv: MonthMovers, { t, locale }: Pick<T, "t" | "locale">, m: string) {
  const riga = mv.flatRegions.find((x) => x.region === "Rīga");
  const rigaRent = mv.rentRegions.find((x) => x.region === "Rīga");
  const flat = riga ?? null;
  const headParts: string[] = [];
  if (mv.carIndex) headParts.push(t("lietoto auto cenas {p}", { p: change(mv.carIndex.pct, t, locale) }));
  if (flat) headParts.push(t("dzīvokļu cenas Rīgā {p}", { p: change(flat.pct, t, locale) }));
  else if (mv.flatIndex) headParts.push(t("dzīvokļu cenas {p}", { p: change(mv.flatIndex.pct, t, locale) }));
  const headline = headParts.length ? `${m[0].toUpperCase()}${m.slice(1)}: ${headParts.join(", ")}` : null;

  const name = (x: Mover) => `${x.make} ${trTitle(x.model ?? "", t)}`;
  const list = (xs: Mover[]) => xs.slice(0, 3).map((x) => `${name(x)} (${fmtPct(x.pct, locale)})`).join(", ");
  const paras: string[] = [];
  if (mv.carIndex)
    paras.push(t("Mēneša laikā to pašu lietoto auto (tas pats modelis, izlaiduma gads un portāls) sludinājumu cenas mainījās par {p}; salīdzināti {n} sludinājumi.", { p: fmtPct(mv.carIndex.pct, locale), n: formatNumber(mv.carIndex.n) }));
  if (mv.carUp.length || mv.carDown.length) {
    const s: string[] = [];
    if (mv.carUp.length) s.push(t("Visvairāk cenas cēlās: {list}.", { list: list(mv.carUp) }));
    if (mv.carDown.length) s.push(t("Visvairāk cenas kritās: {list}.", { list: list(mv.carDown) }));
    paras.push(s.join(" "));
  }
  const fl: string[] = [];
  if (mv.flatIndex) fl.push(t("Dzīvokļu pārdošanas cenas par m² Latvijā: {p}.", { p: change(mv.flatIndex.pct, t, locale) }));
  if (riga) fl.push(t("Rīgā: {p}.", { p: change(riga.pct, t, locale) }));
  if (rigaRent) fl.push(t("Īres cenas Rīgā: {p}.", { p: change(rigaRent.pct, t, locale) }));
  if (fl.length) paras.push(fl.join(" "));
  const e = mv.events;
  paras.push(t("Mēnesī pievienoti {a} jauni sludinājumi, noņemti {r}; cena samazināta {c} reizes un paaugstināta {u} reizes.", { a: formatNumber(e.added), r: formatNumber(e.removed), c: formatNumber(e.cuts), u: formatNumber(e.raises) }));
  return { headline, paras };
}

export async function MonthMoversView({ mv, m }: { mv: MonthMovers; m: string }) {
  const { t, locale } = await getT();
  const { paras } = moversText(mv, { t, locale }, m);
  const pctCell = (p: number) => <td className={p >= 0.05 ? "up" : p <= -0.05 ? "down" : undefined}>{fmtPct(p, locale)}</td>;
  const carTable = (title: string, xs: Mover[]) => xs.length > 0 && (
    <section>
      <h2>{title}</h2>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>{t("Modelis")}</th><th>{t("Izmaiņa")}</th><th>{t("Salīdzināti sludinājumi")}</th></tr></thead>
          <tbody>{xs.map((x) => <tr key={x.key}><td>{x.make} {trTitle(x.model ?? "", t)}</td>{pctCell(x.pct)}<td>{formatNumber(x.n)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
  const rent = new Map(mv.rentRegions.map((x) => [x.region, x]));
  return (
    <article className="movers">
      {paras.map((p, i) => <p key={i}>{p}</p>)}
      <div className="market-grid">
        {carTable(t("Auto: lielākie cenu kāpumi"), mv.carUp)}
        {carTable(t("Auto: lielākie cenu kritumi"), mv.carDown)}
      </div>
      {mv.flatRegions.length > 0 && (
        <section>
          <h2>{t("Dzīvokļu cenu izmaiņa pa pilsētām un novadiem")}</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t("Vieta")}</th><th>{t("Pārdod, €/m²")}</th><th>{t("Īre")}</th><th>{t("Salīdzināti sludinājumi")}</th></tr></thead>
              <tbody>
                {mv.flatRegions.map((x) => {
                  const r = rent.get(x.region);
                  return <tr key={x.key}><td>{regionName(x.region ?? "", locale)}</td>{pctCell(x.pct)}{r ? pctCell(r.pct) : <td>—</td>}<td>{formatNumber(x.n + (r?.n ?? 0))}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="fine">{t("Metode: katram sludinājumam ņemam cenu mēneša sākumā un beigās un salīdzinām tikai līdzīgas grupas (auto – modelis, izlaiduma gads un portāls; dzīvokļi – vieta, istabu skaits un portāls), lai rezultātu nemainītu tas, kādi sludinājumi tirgū ienāk. Grupu izmaiņām ņemam svērto mediānu. Tās ir sludinājumu cenas, nevis darījumu cenas.")}</p>
    </article>
  );
}
