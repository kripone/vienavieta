"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { detectVinBrand } from "@/lib/vin-decoders";

/** VIN ievade → marka pēc WMI → saites uz ārējiem dekoderiem ar jau ievadītu VIN.
 *  Nekādu datu mēs paši no dekoderiem neielādējam — apmeklētājs atver saiti savā pārlūkā,
 *  tāpat kā „Pārbaudīt vēsturi tirgusdati.lv” poga sludinājumos.
 *  Saites atveras TAJĀ PAŠĀ cilnē, lai telefonā ar atpakaļ (←) bultiņu var atgriezties
 *  VienāVietā — jaunā cilnē atpakaļ bultiņa nestrādā, jo tai nav vēstures.
 *  bid.cars / bidfax / AutoAstat tiešas VIN saites nav (vajag izsoles lot ID),
 *  tāpēc tās ir Google site-meklēšana — pie saites tas ir godīgi uzrakstīts. */
export function VinForm({ initial = "" }: { initial?: string }) {
  const { t } = useT();
  const [vin, setVin] = useState(initial.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17));
  const valid = /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
  const bad = /[IOQ]/.test(vin);
  const brand = valid ? detectVinBrand(vin) : null;
  const [copied, setCopied] = useState(false);
  async function copyVin() {
    try { await navigator.clipboard.writeText(vin); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* starpliktuve nav pieejama */ }
  }

  return (
    <div>
      <form className="vin-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="vin-in">{t("VIN numurs")}</label>
        <div className="vin-row">
          <input
            id="vin-in" value={vin} maxLength={17} autoComplete="off" spellCheck={false} inputMode="text"
            placeholder="WVWZZZ1KZ8W123456"
            onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
          />
        </div>
        <small className={`vin-count${vin.length === 17 && !valid ? " err" : ""}`}>
          {vin.length}/17{bad ? ` · ${t("VIN nesatur burtus I, O un Q")}` : ""}
        </small>
      </form>
      {valid && brand && (
        <div className="vin-links">
          <b>{brand.make === "Nezināma marka" ? t("Marka pēc VIN nav atpazīta — vispārīgie avoti") : `${t("Marka pēc VIN")}: ${brand.make}`}</b>
          <p><button type="button" className="btn ghost" onClick={copyVin}>{copied ? t("Nokopēts!") : t("Kopēt VIN")}</button></p>
          <h3>{t("Komplektācija — kas auto ir no rūpnīcas")}</h3>
          <div className="vin-link-grid">
            {brand.specDecoders.map((x) => (
              <a key={x.name} href={x.url(vin)} rel="nofollow">
                <span>{x.name} ↗</span><small>{t(x.note)}{x.viaGoogle ? ` · ${t("Google meklēšana")}` : x.direct ? "" : ` · ${t("ievadi VIN tur")}`}</small>
              </a>
            ))}
          </div>
          <h3>{t("Vēsture — vai nav bijis avārijā vai izsolē")}</h3>
          <div className="vin-link-grid">
            {brand.historyDecoders.map((x) => (
              <a key={x.name} href={x.url(vin)} rel="nofollow">
                <span>{x.name} ↗</span><small>{t(x.note)}{x.viaGoogle ? ` · ${t("Google meklēšana")}` : x.direct ? "" : ` · ${t("ievadi VIN tur")}`}</small>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
