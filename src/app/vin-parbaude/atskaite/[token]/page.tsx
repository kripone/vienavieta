// VIN pārbaudes atskaite (privāta saite, noindex). Dati: src/lib/vin-check.ts.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { vinReportByToken, type Confidence, type VinFinding } from "@/lib/vin-check";
import { PARTNER_DEFAULTS, partnerUrl } from "@/lib/constants";
import { safeHref } from "@/lib/safe-url";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("VIN pārbaudes atskaite"), robots: { index: false, follow: false } };
}

const TYPE_LABEL: Record<VinFinding["type"], string> = {
  auction: "Izsole", damage: "Bojājumi", listing: "Sludinājums", mileage: "Nobraukums", recall: "Atsaukums", other: "Cits",
};
const CONF_LABEL: Record<Confidence, string> = {
  high: "Precīza VIN sakritība", medium: "Avots minēts meklēšanā", low: "Neskaidrs – pārbaudi pats",
};

export default async function VinReportPage(props: { params: Promise<{ token: string }> }) {
  if (process.env.VIN_CHECK === "off") notFound();
  const { token } = await props.params;
  const r = await vinReportByToken(token);
  if (!r) notFound();
  const { t, lp } = await getT();
  const v = r.vehicle;
  const carName = [v.make, v.model, v.year].filter(Boolean).join(" ");
  const nothing = !r.findings.length && !r.own.length;
  const historyUrl = partnerUrl(process.env.CAR_HISTORY_URL || PARTNER_DEFAULTS.carHistory, { vin: "" });
  const findings = [...r.findings].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

  return (
    <main className="wrap mid vin-page vin-report">
      <p className="crumbs"><a href={lp("/vin-parbaude")}>← {t("Jauna pārbaude")}</a></p>
      <h1>{t("VIN pārbaudes atskaite")}</h1>
      <p className="vin-meta">
        <code>{r.vinMasked}</code>{carName ? ` · ${carName}` : ""}{v.engine ? ` · ${v.engine}` : ""}{v.fuel ? ` · ${v.fuel}` : ""}
        <br /><small>{t("Pārbaudīts")} {new Date(r.checkedAt).toLocaleString("lv-LV", { timeZone: "Europe/Riga", dateStyle: "short", timeStyle: "short" })}</small>
      </p>

      <section className={`vin-summary ${nothing ? "none" : "found"}`}>
        <b>{nothing ? t("Publiskajos avotos ieraksti nav atrasti.") : t("Atrasti ieraksti: {n}", { n: r.findings.length + r.own.length })}</b>
        {nothing && <p>{t("Tas nav pierādījums, ka auto vēsture ir tīra.")}</p>}
        {r.summary && <p>{r.summary}</p>}
        {r.warnings.includes("check_digit") && <p className="note">{t("VIN kontrolcipars neatbilst Ziemeļamerikas standartam. Eiropas auto tas ir normāli, bet pārbaudi, vai VIN ierakstīts pareizi.")}</p>}
        {r.error && <p className="note">{t("Interneta meklēšana šoreiz neizdevās – rādām tikai VienāVietā datus.")}</p>}
      </section>

      {(r.conflicts?.length ?? 0) > 0 && (
        <section className="vin-summary conflict">
          <b>{t("Avoti viens otram pretrunā")}</b>
          <ul>{r.conflicts!.map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
      )}

      {r.own.length > 0 && (
        <section>
          <h2>{t("VienāVietā sludinājumi ar šo VIN")}</h2>
          <ul className="vin-list">
            {r.own.map((o) => (
              <li key={o.id}>
                <a href={lp(`/sludinajumi/${o.id}`)}>{o.title}</a>
                <small>
                  {new Date(o.createdAt).toLocaleDateString("lv-LV")} · {o.source}
                  {o.price ? ` · ${formatNumber(o.price)} €` : ""}{o.mileageKm ? ` · ${formatNumber(o.mileageKm)} km` : ""}
                  {o.status !== "active" ? ` · ${t("noņemts")}` : ""}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {findings.length > 0 && (
        <section>
          <h2>{t("Atrasts internetā")}</h2>
          <ul className="vin-list">
            {findings.map((f, i) => (
              <li key={i} className={`conf-${f.confidence}`}>
                <div className="vf-head">
                  <span className="vf-type">{t(TYPE_LABEL[f.type])}</span>
                  {f.date && <span>{f.date}</span>}
                  <span className={`vf-conf ${f.confidence}`}>{t(CONF_LABEL[f.confidence])}</span>
                </div>
                <b>{f.title}</b>
                {f.description && <p>{f.description}</p>}
                <small>
                  {[f.mileageKm != null ? `${formatNumber(f.mileageKm)} km` : null, f.priceText ?? (f.priceEur ? `${formatNumber(f.priceEur)} €` : null), f.country].filter(Boolean).join(" · ")}
                </small>
                <div>
                  {f.sourceUrl ? (
                    <a href={safeHref(f.sourceUrl)} rel="nofollow noopener noreferrer">{f.sourceName} ↗</a>
                  ) : <span>{f.sourceName}</span>}
                </div>
              </li>
            ))}
          </ul>
          <p className="note">{t("Informācija no trešo pušu lapām, kā to atrod Google. Pirms lēmuma atver avotu un pārliecinies pats.")}</p>
        </section>
      )}

      {(r.sourcesRead?.length ?? 0) > 0 && (
        <section className="vin-sources">
          <h2>{t("Nolasītās lapas")}</h2>
          <ul>
            {r.sourcesRead!.map((s) => (
              <li key={s.url + s.status}>
                <a href={safeHref(s.url)} rel="nofollow noopener noreferrer">{s.url}</a> – {s.ok ? t("nolasīta") : `${t("nepieejama")} (${s.status})`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.sourcesChecked.length > 0 && (
        <details className="vin-sources">
          <summary>{t("Google meklēšanas avoti")} ({r.sourcesChecked.length})</summary>
          <ul>
            {r.sourcesChecked.map((s) => (
              <li key={s.url}><a href={safeHref(s.url)} rel="nofollow noopener noreferrer">{s.domain}</a>{s.vinInUrl ? " ✓ VIN" : ""}</li>
            ))}
          </ul>
        </details>
      )}

      {(r.sourcesUnavailable?.length ?? 0) > 0 && (
        <p className="note">{t("Nepieejami avoti (robotu pārbaude vai kļūda, neapejam)")}: {r.sourcesUnavailable!.map((u) => u.domain).join(", ")}</p>
      )}

      {historyUrl && (
        <section className="partner-box">
          <h2>{t("Pilna vēsture")}</h2>
          <p>{t("Nobraukuma ieraksti, negadījumi, īpašnieku skaits un vai auto nav zagts – pēc VIN koda.")}</p>
          <a className="btn" href={historyUrl} target="_blank" rel="sponsored nofollow noopener">{t("Pārbaudīt auto vēsturi")} ↗</a>
          <p className="fine">{t("Maksas pakalpojums partnera vietnē; par pirkumu VienāVietā var saņemt komisiju.")}</p>
        </section>
      )}
    </main>
  );
}
