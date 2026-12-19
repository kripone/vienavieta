// Sludinājuma lapas bloks „Ēka un apkārtne” (lietotājs 2026-12-19): īss kopsavilkums no mūsu datubāzes
// (VZD ēkas dati, BIS energoklase, GTFS pieturas, OSM objekti) – ātrs un indeksējams; pilnā atskaite zem saites.
// Ārējos servisus (plūdi, troksnis) šeit neizsaucam, lai lapa nepalēninātos.
import { getT } from "@/i18n/server";
import { TRANSIT_MODE } from "@/lib/constants";
import { soft } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { energyCertFor, houseFacts, nearbyPois, nearbyStops, walkMin } from "@/lib/nearby";
import { materialLabels } from "@/lib/vzd";

type L = { id: string; address: string | null; lat: number | null; lon: number | null; geoPrecision: string | null; status: string };
const SHOW_KINDS = ["school", "kindergarten", "shop", "pharmacy", "health", "park"];
const page = "sludinajumi/[id]:area-facts";

export async function AreaFacts({ l, region, place }: { l: L; region: string | null; place: string | null }) {
  const { t, lp } = await getT();
  const exact = l.geoPrecision === "street" && l.lat != null && l.lon != null;
  const [house, cert, stops, pois] = await Promise.all([
    houseFacts(l).catch(soft(page, null)),
    energyCertFor(l, [region, place]).catch(soft(page, null)),
    exact ? nearbyStops(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
    exact ? nearbyPois(l.lat!, l.lon!).catch(soft(page, null)) : Promise.resolve(null),
  ]);
  const year = house?.builtYear ?? cert?.builtYear ?? null;
  const floors = house?.floors ?? cert?.floors ?? null;
  const mat = materialLabels(house?.material);
  const near = (pois ?? []).filter((k) => SHOW_KINDS.includes(k.key) && k.items.length);
  const hasBuilding = year != null || floors != null || mat.length > 0 || !!cert?.energyClass;
  if (!hasBuilding && !stops?.length && !near.length) return null;
  const dist = (m: number) => `${formatNumber(m, 0)} m · ~${walkMin(m)} min`;

  return (
    <section className="area-facts">
      <h2>{t("Ēka un apkārtne")}</h2>
      <div className="af-grid">
        {hasBuilding && (
          <div className="af-card">
            <h3>{t("Ēka")}</h3>
            <ul>
              {year != null && <li>{t("Ekspluatācijā kopš")}: <b>{year}</b></li>}
              {floors != null && <li>{t("Virszemes stāvi")}: <b>{floors}</b></li>}
              {mat.length > 0 && <li>{t("Sienu materiāls")}: <b>{mat.map((m) => t(m)).join(", ")}</b></li>}
              {cert?.energyClass && <li>{t("Energoefektivitātes klase")}: <b className={`eclass eclass-${cert.energyClass}`}>{cert.energyClass}</b></li>}
            </ul>
          </div>
        )}
        {!!stops?.length && (
          <div className="af-card">
            <h3>{t("Sabiedriskais transports")}</h3>
            <ul>
              {stops.slice(0, 3).map((s) => {
                const modes = [...new Set(s.routes.map((r) => r.split(":")[0]))].map((m) => t(TRANSIT_MODE[m] ?? "Autobuss"));
                return <li key={s.name}><b>{s.name}</b> <span className="muted">· {dist(s.dist)}</span><br /><span className="muted">{modes.join(", ")}</span></li>;
              })}
            </ul>
          </div>
        )}
        {near.length > 0 && (
          <div className="af-card">
            <h3>{t("Tuvumā")}</h3>
            <ul>
              {near.map((k) => (
                <li key={k.key}>{t(k.label)}: <b>{k.items[0].name ?? t("bez nosaukuma")}</b> <span className="muted">· {dist(k.items[0].dist)}</span></li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="fine">
        {t("Attālums taisnā līnijā, laiks kājām aptuvens. Avoti: VZD, BIS, Rīgas Satiksme, ATD, Vivi, © OpenStreetMap līdzautori.")}
        {l.status === "active" && <> <a href={lp(`/sludinajumi/${l.id}/atskaite`)}>{t("Pilna atskaite — plūdi, troksnis, darījumi →")}</a></>}
      </p>
    </section>
  );
}
