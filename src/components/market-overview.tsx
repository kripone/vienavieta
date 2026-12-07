import { getT } from "@/i18n/server";
import { trTitle } from "@/i18n/content";
import { formatNumber, formatPrice } from "@/lib/format";
import type { MarketOverview as MO } from "@/lib/search";

/** SEO lapu bloks „Tirgus šobrīd”: īss, no aktīvajiem sludinājumiem ģenerēts teksts un tabula (katrai lapai savs saturs). */
export async function MarketOverview({ mo, title, rent, roomHref }: { mo: MO; title: string; rent?: boolean; roomHref?: (rooms: string) => string | undefined }) {
  const { t } = await getT();
  const money = (v: number) => (rent ? `${formatNumber(v)} ${t("€/mēn.")}` : formatPrice(v));
  const sqmTxt = (x: number) => `${x < 50 ? String(x).replace(".", ",") : formatNumber(x)} €/m²`;
  return (
    <section className="market-ov">
      <h2>{t("Tirgus šobrīd: {x}", { x: title })}</h2>
      {mo.kind === "vehicle" ? (
        <>
          <p>
            {mo.year != null && mo.km != null && t("Tipiskais sludinājums ir {y}. gada auto ar aptuveni {km} km nobraukumu.", { y: mo.year, km: formatNumber(mo.km) })}{" "}
            {mo.autoPct != null && t("{p}% piedāvājuma ir ar automātisko ātrumkārbu.", { p: mo.autoPct })}{" "}
            {mo.fuel && t("Biežākā degviela: {f} ({p}%).", { f: t(mo.fuel.name).toLowerCase(), p: mo.fuel.pct })}
          </p>
          {mo.top.length > 0 && (
            <table className="mo-table">
              <thead>
                <tr><th>{t(mo.topBy === "make" ? "Marka" : "Modelis")}</th><th>{t("Sludinājumi")}</th><th>{t("Cenas mediāna")}</th></tr>
              </thead>
              <tbody>
                {mo.top.map((r) => <tr key={r.name}><td>{mo.topBy === "model" ? trTitle(r.name, t) : r.name}</td><td>{formatNumber(r.n)}</td><td>{r.median != null ? formatPrice(r.median) : "–"}</td></tr>)}
              </tbody>
            </table>
          )}
        </>
      ) : (
        <>
          {mo.rooms.length > 0 && (
            <table className="mo-table">
              <thead>
                <tr><th>{t("Istabas")}</th><th>{t("Sludinājumi")}</th><th>{t("Lētākie no")}</th><th>{t("Cenas mediāna")}</th><th>{t("€/m² mediāna")}</th></tr>
              </thead>
              <tbody>
                {mo.rooms.map((r) => {
                  // istabu skaits – saite uz attiecīgo SEO lapu (iekšējās saites „vienistabas/divistabu … īre <pilsētā>” vaicājumiem)
                  const href = roomHref?.(r.rooms);
                  return <tr key={r.rooms}><td>{href ? <a href={href}>{r.rooms}</a> : r.rooms}</td><td>{formatNumber(r.n)}</td><td>{r.low != null ? money(r.low) : "–"}</td><td>{r.median != null ? money(r.median) : "–"}</td><td>{r.sqm != null ? sqmTxt(r.sqm) : "–"}</td></tr>;
                })}
              </tbody>
            </table>
          )}
          {mo.sizes && mo.sizes.length > 0 && (
            <table className="mo-table">
              <thead>
                <tr><th>{t("Platība")}</th><th>{t("Sludinājumi")}</th><th>{t("Cenas mediāna")}</th><th>{t("€/m² mediāna")}</th></tr>
              </thead>
              <tbody>
                {mo.sizes.map((r) => (
                  <tr key={r.from}>
                    <td>{r.from === 0 ? t("līdz {a} m²", { a: formatNumber(r.to ?? 0) }) : r.to == null ? t("virs {a} m²", { a: formatNumber(r.from) }) : `${formatNumber(r.from)}–${formatNumber(r.to)} m²`}</td>
                    <td>{formatNumber(r.n)}</td><td>{r.median != null ? money(r.median) : "–"}</td><td>{r.sqm != null ? (rent ? `${sqmTxt(r.sqm)} ${t("mēnesī")}` : sqmTxt(r.sqm)) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {mo.cheap.length > 0 && (
            <p>
              {t("Lētākais kvadrātmetrs: {list}.", { list: mo.cheap.map((x) => `${x.name} (${sqmTxt(x.sqm)})`).join(", ") })}{" "}
              {t("Dārgākais: {list}.", { list: mo.dear.map((x) => `${x.name} (${sqmTxt(x.sqm)})`).join(", ") })}
            </p>
          )}
        </>
      )}
      <p className="fine">{t("Aprēķināts no aktīvajiem sludinājumiem, dublikāti skaitīti vienreiz; atjaunojas automātiski.")}</p>
    </section>
  );
}
