// Īpašuma atskaite (lietotājs 2026-12-18): vēsture un tirgus dati par vienu īpašuma sludinājumu.
// Dati: src/lib/property-report.ts, src/lib/history.ts, src/lib/vzd.ts (VZD atvērtie dati, CC BY 4.0). Bez kartes.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { trTitle } from "@/i18n/content";
import { getListing } from "@/lib/listings";
import { listingHistory } from "@/lib/history";
import { dealsForListing } from "@/lib/vzd";
import { priceEvals } from "@/lib/price-eval";
import { soft } from "@/lib/errors";
import { formatNumber, formatPrice } from "@/lib/format";
import { safeHref } from "@/lib/safe-url";
import { FLOOD, NOISE, SOURCE_LABEL, TRANSIT_MODE } from "@/lib/constants";
import { floodAt } from "@/lib/flood";
import { noiseAt, noiseRange } from "@/lib/noise";
import { energyCertFor, houseFacts, nearbyPois, nearbyStops, poisLoaded, walkMin } from "@/lib/nearby";
import { materialLabels } from "@/lib/vzd";
import { areaMarket, rentYield, sameObjectListings, vzdTrend } from "@/lib/property-report";
import { PriceHistory } from "@/components/price-history";
import { VzdDeals } from "@/components/vzd-deals";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { t } = await getT();
  const { id } = await props.params;
  const d = await getListing(id).catch(() => null);
  return { title: d ? `${t("Īpašuma atskaite")}: ${trTitle(d.l.title, t)}` : t("Īpašuma atskaite"), robots: { index: false, follow: true } };
}

const DAY = 86_400_000;

export default async function PropertyReportPage(props: Props) {
  const { t, lp, locale } = await getT();
  const { id } = await props.params;
  const d = await getListing(id).catch(() => null);
  if (!d || d.l.kind !== "property" || d.l.status === "deleted" || d.l.status === "hidden" || d.l.status === "pending") notFound();
  const l = d.l;
  const page = "sludinajumi/[id]/atskaite";
  const exactGeo = l.geoPrecision === "street" && l.lat != null && l.lon != null;
  const [history, same, market, yieldR, trend, vzd, evals, flood, noise, pois, poisReady, stops, cert, house] = await Promise.all([
    listingHistory({ id: l.id, price: l.price, createdAt: l.createdAt }).catch(soft(page, null)),
    sameObjectListings(l).catch(soft(page, [])),
    areaMarket(l).catch(soft(page, null)),
    rentYield(l).catch(soft(page, null)),
    vzdTrend(l).catch(soft(page, [])),
    l.propertyType === "Dzīvoklis" && l.deal === "sell" ? dealsForListing(l).catch(soft(page, null)) : Promise.resolve(null),
    priceEvals([l.id]).catch(soft(page, new Map())),
    exactGeo ? floodAt(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
    exactGeo ? noiseAt(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
    exactGeo ? nearbyPois(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
    poisLoaded().catch(soft(page, false)),
    exactGeo ? nearbyStops(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
    energyCertFor(l, [d.region, d.place]).catch(soft(page, null)),
    houseFacts(l).catch(soft(page, null)),
  ]);
  const noiseLevel = noise?.lden != null ? NOISE.LEVELS.find((x) => noise.lden! >= x.min)!.label : null;
  // plūdi: biežākais scenārijs, kurā punkts applūst (10 % → 1 % → 0,5 %)
  const floodHit = flood ? FLOOD.SCENARIOS.filter((x) => flood[x.key] != null).sort((a, b) => b.p - a.p)[0] ?? null : null;
  const evaluation = evals.get(l.id) ?? null;
  // tirgusdati.lv (lietotājs 2026-12-18): vēsture arī pirms 2026. gada novembra – pēc šī vai tā paša objekta
  // ss.com/city24 sludinājuma adreses (viņu datus neievācam, tikai saite)
  const tdSrc = [{ source: l.source, externalUrl: l.externalUrl }, ...same].find((x) => (x.source === "ss.com" || x.source === "city24.lv") && safeHref(x.externalUrl));
  const tirgusDatiUrl = tdSrc ? `https://tirgusdati.lv/vesture?q=${encodeURIComponent(safeHref(tdSrc.externalUrl)!)}` : null;
  // kadastrakarte.lv: zemes vienību robežas kartē (mūsu atskaitē karte apzināti nav)
  const kadastraKarteUrl = l.lat != null && l.lon != null
    ? `https://kadastrakarte.lv/ipasumu-karte?ll=${l.lat.toFixed(5)}%2C${l.lon.toFixed(5)}&z=${exactGeo ? 18 : 15}`
    : null;
  const area = l.areaM2 ? Number(l.areaM2) : null;
  const perM2 = area && area >= 10 ? Math.round(l.price / area) : null;
  const dateFmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric" });
  const firstSeen = [l.createdAt, ...same.map((s) => s.firstSeen)].reduce((a, b) => (b < a ? b : a));
  const daysOnMarket = Math.max(0, Math.round((Date.now() - firstSeen.getTime()) / DAY));
  const firstPrice = same.length && same[0].firstSeen < l.createdAt ? same[0].firstPrice : history?.first ?? l.price;
  const changePct = firstPrice ? Math.round(((l.price - firstPrice) / firstPrice) * 100) : 0;
  const unit = market?.perM2 ? " €/m²" : " €";
  const rent = l.deal === "rent";
  const money = (v: number) => (market?.perM2 && rent ? `${formatNumber(Math.round(v * 10) / 10, 1)}${unit}` : `${formatNumber(Math.round(v))}${unit}`);
  const mine = market?.perM2 ? perM2 : l.price;
  const vsMedian = market && mine ? Math.round(((mine - market.median) / market.median) * 100) : null;

  // kopsavilkums – tikai teikumi, kuriem ir dati
  const summary: string[] = [];
  summary.push(t("Tirgū vismaz {n} dienas (pirmoreiz redzēts {d}).", { n: daysOnMarket, d: dateFmt.format(firstSeen) }));
  if (changePct) summary.push(t(changePct < 0 ? "Cena kopš pirmās reizes samazināta par {p}%." : "Cena kopš pirmās reizes palielināta par {p}%.", { p: Math.abs(changePct) }));
  if (same.length) summary.push(t("Šis objekts atrasts vēl {n} sludinājumos (citos portālos vai agrāk).", { n: same.length }));
  if (vsMedian != null && Math.abs(vsMedian) >= 3) summary.push(t(vsMedian < 0 ? "Par {p}% lētāk nekā līdzīgu piedāvājumu mediāna šajā vietā." : "Par {p}% dārgāk nekā līdzīgu piedāvājumu mediāna šajā vietā.", { p: Math.abs(vsMedian) }));
  else if (vsMedian != null) summary.push(t("Cena atbilst līdzīgu piedāvājumu mediānai šajā vietā."));
  if (vzd?.median && perM2) {
    const p = Math.round(((perM2 - vzd.median) / vzd.median) * 100);
    summary.push(t(p < 0 ? "Par {p}% zem reālo darījumu mediānas šajā mājā (VZD)." : "Par {p}% virs reālo darījumu mediānas šajā mājā (VZD).", { p: Math.abs(p) }));
  }
  if (flood) summary.push(floodHit
    ? t(floodHit.kind === "sea" ? "Atrodas jūras vējuzplūdu zonā ({p}% varbūtība gadā, ūdens dziļums {d})." : "Atrodas pavasara palu zonā ({p}% varbūtība gadā, ūdens dziļums {d}).", { p: formatNumber(floodHit.p, 1), d: FLOOD.DEPTHS[flood[floodHit.key]! - 1] })
    : t("Nav plūdu zonā nevienā LVĢMC scenārijā (līdz 0,5% varbūtībai)."));
  if (noise?.lden != null && noise.lden >= 65) summary.push(t("Skaļa vieta: pie ēkas {r} diennaktī (LVĢMC trokšņa karte).", { r: noiseRange(noise.lden, 75) }));
  const stop0 = stops?.[0];
  if (stop0) summary.push(t("Tuvākā pietura „{s}” {m} m attālumā.", { s: stop0.name, m: formatNumber(stop0.dist, 0) }));
  if (cert?.energyClass) summary.push(t("Ēkas energoefektivitātes klase: {c}.", { c: cert.energyClass }));
  if (yieldR) summary.push(t("Aptuvenā bruto īres atdeve: {p}% gadā.", { p: formatNumber(yieldR.yieldPct, 1) }));

  return (
    <main className="wrap report-page">
      <p className="crumbs"><a href={lp(`/sludinajumi/${l.id}`)}>← {t("Atpakaļ uz sludinājumu")}</a></p>
      <h1>{t("Īpašuma atskaite")}</h1>
      <p className="lead"><strong>{trTitle(l.title, t)}</strong> · {formatPrice(l.price)}{perM2 ? ` · ${formatNumber(perM2)} €/m²` : ""}{d.place ? ` · ${d.place}` : ""}</p>

      <section className="report-sec wide">
        <h2>{t("Kopsavilkums")}</h2>
        <ul className="report-list">{summary.map((s) => <li key={s}>{s}</li>)}</ul>
        {evaluation && <p className="muted">{t("Salīdzināts ar {n} līdzīgiem sludinājumiem.", { n: evaluation.n })}</p>}
      </section>

      {/* ja objekts bijis tirgū agrāk citā sludinājumā, šī ieraksta vēsture („0 dienas”) maldinātu – to rāda tabula zemāk */}
      {history && !same.some((x) => x.firstSeen < l.createdAt) && (
        <section className="report-sec wide">
          <PriceHistory h={history} external={l.source !== "own"} speed={null} />
        </section>
      )}

      <section className="report-sec wide">
        <h2>{t("Šis objekts citur un agrāk")}</h2>
        {same.length ? (
          <table className="report-table">
            <thead><tr><th>{t("Avots")}</th><th>{t("Pirmoreiz")}</th><th>{t("Sākuma cena")}</th><th>{t("Pēdējā cena")}</th><th>{t("Statuss")}</th></tr></thead>
            <tbody>
              {same.map((s) => (
                <tr key={s.id}>
                  <td><a href={lp(`/sludinajumi/${s.id}`)}>{SOURCE_LABEL[s.source] ?? s.source}</a></td>
                  <td>{dateFmt.format(s.firstSeen)}</td>
                  <td>{formatPrice(s.firstPrice)}</td>
                  <td>{formatPrice(s.lastPrice)}</td>
                  <td>{s.status === "active" ? t("Aktīvs") : t("Noņemts")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">{t("Citos portālos vai agrāk šo objektu neatradām (salīdzinām vietu, platību, istabas un stāvu).")}</p>
        )}
        {tirgusDatiUrl && (
          <p>
            {t("Vēsture pirms 2026. gada novembra:")} <a className="btn" href={tirgusDatiUrl} rel="nofollow">{t("Pārbaudīt vēsturi tirgusdati.lv")} ↗</a>
            <span className="fine"> {t("Atvērsies tajā pašā logā; atpakaļ tiksi ar pārlūka bultiņu. Saite jau ir ielikta, nekas nav jākopē.")}</span>
          </p>
        )}
      </section>

      {market && (
        <section className="report-sec">
          <h2>{t("Piedāvājums šajā vietā")}</h2>
          <ul className="report-list">
            <li>
              {t("Līdzīgi sludinājumi tagad: {n}", { n: market.n })}{" "}
              {/* tie paši kritēriji kā areaMarket: vieta, īpašuma veids, darījums (2026-12-19, lietotājs: „lai var redzēt, kuri”) */}
              <a href={lp(`/?${new URLSearchParams({ cat: "property", ptype: l.propertyType ?? "", deal: l.deal ?? "", loc: `p:${l.placeId}`, sort: "cheap" })}`)} rel="nofollow">{t("Skatīt sarakstu →")}</a>
            </li>
            <li>{t("Mediāna: {v}", { v: money(market.median) })}{mine ? ` · ${t("šis: {v}", { v: money(mine) })}` : ""}</li>
            <li>{t("Lētākie 10% līdz {a}, dārgākie 10% no {b}", { a: money(market.p10), b: money(market.p90) })}</li>
            {market.rank != null && <li>{t("Šis ir lētāks nekā {p}% līdzīgu piedāvājumu.", { p: 100 - market.rank })}</li>}
            {market.roomsMedian != null && l.rooms != null && <li>{t("{r} istabu dzīvokļu mediāna: {v} ({n} sludinājumi)", { r: l.rooms, v: money(market.roomsMedian), n: market.roomsN })}</li>}
          </ul>
        </section>
      )}

      {vzd && <VzdDeals data={vzd} perM2={perM2} />}

      {trend.length > 1 && (
        <section className="report-sec">
          <h2>{t("Darījumu cenas apkārtnē pa gadiem")}</h2>
          <table className="report-table">
            <thead><tr><th>{t("Gads")}</th><th>{t("Darījumi")}</th><th>{t("Mediāna €/m²")}</th></tr></thead>
            <tbody>{trend.map((y) => <tr key={y.year}><td>{y.year}</td><td>{y.n}</td><td>{formatNumber(y.median)}</td></tr>)}</tbody>
          </table>
          <p className="muted">{t("Dzīvokļu pirkuma darījumi ~400 m rādiusā. Avots: Valsts zemes dienests (data.gov.lv, CC BY 4.0).")}</p>
        </section>
      )}


      {(house || cert) && (
        <section className="report-sec">
          <h2>{t("Ēka")}</h2>
          <ul className="report-list">
            {(() => {
              const year = house?.builtYear ?? cert?.builtYear ?? null;
              const floors = house?.floors ?? cert?.floors ?? null;
              const mat = materialLabels(house?.material);
              return (
                <>
                  {year != null && <li>{t("Ekspluatācijā kopš")}: <b>{year}</b>{cert?.rebuiltYear ? <> ({t("pārbūvēta {y}", { y: cert.rebuiltYear })})</> : null}{l.builtYear && Math.abs(l.builtYear - year) > 2 ? <span className="muted"> — {t("sludinājumā norādīts {v}", { v: l.builtYear })}</span> : null}</li>}
                  {floors != null && <li>{t("Virszemes stāvi")}: <b>{floors}</b>{l.floors && l.floors !== floors ? <span className="muted"> — {t("sludinājumā norādīts {v}", { v: l.floors })}</span> : null}</li>}
                  {mat.length > 0 && <li>{t("Sienu materiāls")}: <b>{mat.map((m) => t(m)).join(", ")}</b></li>}
                </>
              );
            })()}
            {cert && (
              <li>
                {t("Energoefektivitātes klase")}: <b className={`eclass eclass-${cert.energyClass}`}>{cert.energyClass}</b>
                {cert.heatingKwhM2 != null && <> · {t("apkurei {n} kWh/m² gadā", { n: formatNumber(cert.heatingKwhM2, 0) })}</>}
                <span className="muted"> ({cert.valid ? t("sertifikāts spēkā") : t("sertifikāts beidzies")}{cert.issued ? `, ${dateFmt.format(new Date(cert.issued))}` : ""})</span>
              </li>
            )}
          </ul>
          {cert && <p className="muted">{t("Energosertifikāts attiecas uz visu ēku vai tās daļu, ko vērtējis eksperts; dzīvokļa faktiskais patēriņš var atšķirties.")}</p>}
          <p className="fine">{[house && t("Ēkas dati: VZD darījumu atvērtie dati (CC BY 4.0)."), cert && t("Energosertifikāts: BIS ēku energosertifikātu reģistrs (data.gov.lv, CC0).")].filter(Boolean).join(" ")}</p>
        </section>
      )}

      {l.kind === "property" && exactGeo && (
        <section className="report-sec">
          <h2>{t("Tuvumā")}</h2>
          {!poisReady || !pois ? (
            <p className="muted">{t("Dati par apkārtni vēl tiek ielādēti. Mēģini vēlāk.")}</p>
          ) : (
            <table className="report-table">
              <tbody>
                {pois.map((k) => (
                  <tr key={k.key}>
                    <th>{t(k.label)}</th>
                    <td>
                      {k.items.length ? k.items.map((p, i) => (
                        <div key={i}>{p.name ?? t("bez nosaukuma")} <span className="muted">· {formatNumber(p.dist, 0)} m · ~{walkMin(p.dist)} min {t("kājām")}</span></div>
                      )) : <span className="muted">{t("nav 1,5 km rādiusā")}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="fine">{t("Dati: © OpenStreetMap līdzautori (ODbL). Attālums taisnā līnijā, laiks kājām aptuvens. Karte var būt nepilnīga.")}</p>
        </section>
      )}

      {l.kind === "property" && exactGeo && stops && (
        <section className="report-sec">
          <h2>{t("Sabiedriskais transports")}</h2>
          {stops.length ? (
            <ul className="report-list">
              {stops.map((s) => {
                const by = new Map<string, string[]>();
                for (const r of s.routes) {
                  const [m, n] = r.split(":");
                  by.set(m, [...(by.get(m) ?? []), n]);
                }
                return (
                  <li key={s.name}>
                    <b>{s.name}</b> <span className="muted">· {formatNumber(s.dist, 0)} m · ~{walkMin(s.dist)} min</span>
                    <div>{[...by].map(([m, ns]) => `${t(TRANSIT_MODE[m] ?? "Autobuss")} ${ns.join(", ")}`).join(" · ")}</div>
                    <div className="muted">{t("~{n} atiešanas darbdienā", { n: formatNumber(s.departures, 0) })}</div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{t("800 m rādiusā nav sabiedriskā transporta pieturu ar darbdienas reisiem.")}</p>
          )}
          <p className="fine">{t("Avots: Rīgas Satiksmes, ATD un Vivi kustības saraksti (GTFS, data.gov.lv, CC0).")}</p>
        </section>
      )}

      {l.kind === "property" && (
        <section className="report-sec">
          <h2>{t("Plūdu risks")}</h2>
          {!exactGeo ? (
            <p className="muted">{t("Precīza adrese nav zināma — plūdu risku pēc koordinātām nevaram noteikt.")}</p>
          ) : !flood ? (
            <p className="muted">{t("Plūdu kartes šobrīd nav pieejamas. Mēģini vēlāk.")}</p>
          ) : (
            <>
              <table className="report-table">
                <thead><tr><th>{t("Scenārijs")}</th><th>{t("Pavasara pali")}</th><th>{t("Jūras vējuzplūdi")}</th></tr></thead>
                <tbody>
                  {[10, 1, 0.5].map((p) => (
                    <tr key={p}>
                      <td>{t(p === 10 ? "10% — reizi ~10 gados" : p === 1 ? "1% — reizi ~100 gados" : "0,5% — reizi ~200 gados")}</td>
                      {(["spring", "sea"] as const).map((k) => {
                        const v = flood[`${k}:${p}`];
                        return <td key={k}>{v ? `${t("applūst")}, ${FLOOD.DEPTHS[v - 1]}` : t("neapplūst")}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted">{t("Pārbaudīts ēkas punktā. Augstākos stāvos ūdens dzīvokli tieši neskar, bet var applūst pagrabs, piebraucamais ceļš un komunikācijas.")}</p>
            </>
          )}
          <p className="fine">{t("Avots: LVĢMC Plūdu riska informācijas sistēma (pris.lvgmc.lv), 3. cikla plūdu draudu kartes 2026–2031, licence CC BY-NC 4.0. Kartes ir modelētas un nav juridisks apliecinājums.")}</p>
        </section>
      )}
      {l.kind === "property" && (
        <section className="report-sec">
          <h2>{t("Troksnis")}</h2>
          {!exactGeo ? (
            <p className="muted">{t("Precīza adrese nav zināma — troksni pēc koordinātām nevaram noteikt.")}</p>
          ) : !noise ? (
            <p className="muted">{t("Trokšņa kartes šobrīd nav pieejamas. Mēģini vēlāk.")}</p>
          ) : noise.lden == null && noise.lnight == null ? (
            <p>{t("Neatrodas kartētā trokšņa zonā: Rīgā tas nozīmē zem 50 dB, pie lielajiem ceļiem, dzelzceļa un lidostas — zem 45 dB. Mazākas ielas ārpus Rīgas kartēs nav iekļautas.")}</p>
          ) : (
            <>
              <ul className="report-list">
                {noise.lden != null && <li>{t("Diennakts vidējais (Lden)")}: <b>{noiseRange(noise.lden, 75)}</b>{noiseLevel && <> — {t(noiseLevel)}</>}</li>}
                <li>{t("Naktī (Lnight)")}: <b>{noise.lnight != null ? noiseRange(noise.lnight, 70) : t("zem kartes sliekšņa")}</b></li>
                {noise.src != null && <li>{t("Skaļākais avots")}: {t(NOISE.SOURCES[noise.src].label)}</li>}
              </ul>
              <p className="muted">{t("Modelēts troksnis pie ēkas fasādes ārpusē. Telpās tas ir krietni klusāks, īpaši ar jauniem logiem un logiem uz pagalmu. PVO iesaka, lai satiksmes troksnis diennaktī nepārsniegtu ~53 dB, naktī ~45 dB.")}</p>
            </>
          )}
          <p className="fine">{t("Avots: LVĢMC stratēģiskās trokšņa kartes (Rīgas aglomerācija, lielie autoceļi, dzelzceļš, lidosta), licence CC BY-NC 4.0. Kartes ir modelētas un nav mērījums.")}</p>
        </section>
      )}
      {yieldR && (
        <section className="report-sec">
          <h2>{t("Īres atdeve")}</h2>
          <p>{t("Īres sludinājumu mediāna šajā vietā: {v} €/m² mēnesī ({n} sludinājumi). Ja izīrētu par šādu cenu, bruto atdeve būtu ~{p}% gadā (bez nodokļiem, apsaimniekošanas un tukšajiem mēnešiem).", { v: formatNumber(yieldR.rentPerM2, 1), n: yieldR.n, p: formatNumber(yieldR.yieldPct, 1) })}</p>
        </section>
      )}

      {kadastraKarteUrl && (
        <section className="report-sec">
          <h2>{t("Kadastra karte")}</h2>
          <p>{t("Zemes vienību robežas, kadastra dati, apgrūtinājumi un teritorijas plānojums kartē — kadastrakarte.lv.")}</p>
          <a className="btn" href={kadastraKarteUrl} rel="nofollow">{t("Skatīt kadastra kartē")} ↗</a>
          <p className="fine">{exactGeo ? t("Karte atvērsies tieši pie šīs adreses.") : t("Precīza adrese nav zināma — karte atvērsies apkārtnē.")}</p>
        </section>
      )}

      <p className="fine">{t("Atskaite veidota no VienāVietā datiem (sludinājumi kopš 2026. gada novembra) un Valsts zemes dienesta atvērtajiem datiem. Tā ir informatīva un neaizstāj vērtētāja atzinumu.")}</p>
    </main>
  );
}
