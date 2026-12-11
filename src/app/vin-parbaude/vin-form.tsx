"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

/** Avoti, kurus lietotājs atver pats savā pārlūkā ar jau ievadītu VIN (lietotāja saraksts 2026-12-11). */
const SOURCES: { name: string; note: string; url: (v: string) => string }[] = [
  { name: "stat.vin", note: "Copart / IAAI arhīvs", url: (v) => `https://stat.vin/cars/${v}` },
  { name: "bid.cars", note: "Copart / IAAI arhīvs", url: (v) => `https://www.google.com/search?q=site%3Abid.cars+${v}` },
  { name: "bidfax.info", note: "izsoļu foto arhīvs", url: (v) => `https://www.google.com/search?q=site%3Abidfax.info+${v}` },
  { name: "AutoAstat", note: "izsoļu vēsture", url: (v) => `https://www.google.com/search?q=site%3Aautoastat.com+${v}` },
  { name: "autoauctionhistory", note: "izsoļu vēsture", url: (v) => `https://www.google.com/search?q=site%3Aautoauctionhistory.com+${v}` },
  { name: "Copart", note: "aktīvās izsoles", url: (v) => `https://www.copart.com/lotSearchResults?query=${v}` },
  { name: "IAAI", note: "aktīvās izsoles", url: (v) => `https://www.iaai.com/Search?Keyword=${v}` },
  { name: "Google", note: "precīzs VIN visur", url: (v) => `https://www.google.com/search?q=%22${v}%22` },
];

const STEPS = ["Pārbaudām VienāVietā sludinājumus", "Meklējam publiskajā internetā", "Meklējam izsoļu arhīvos", "Veidojam atskaiti"];

/** VIN ievade → POST /api/vin → atskaites lapa. */
export function VinForm({ initial = "" }: { initial?: string }) {
  const { t, locale, lp } = useT();
  const router = useRouter();
  const [vin, setVin] = useState(initial.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17));
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 6000);
    return () => clearInterval(id);
  }, [busy]);

  const valid = /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
  const bad = /[IOQ]/.test(vin);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setStep(0); setErr("");
    try {
      const r = await fetch("/api/vin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ vin, lang: locale }) });
      const j = (await r.json().catch(() => ({}))) as { token?: string; error?: string };
      if (j.token) return router.push(lp(`/vin-parbaude/atskaite/${j.token}`));
      setErr(
        j.error === "limit" ? t("Šodien pārbaužu limits ir sasniegts. Pamēģini rīt.")
        : j.error === "budget" ? t("Šodien pārbaudes ir aizņemtas. Pamēģini rīt.")
        : j.error === "invalid" ? t("VIN nav derīgs.")
        : t("Pārbaude neizdevās. Pamēģini vēlreiz pēc brīža."),
      );
    } catch {
      setErr(t("Pārbaude neizdevās. Pamēģini vēlreiz pēc brīža."));
    }
    setBusy(false);
  }

  return (
    <form className="vin-form" onSubmit={submit}>
      <label htmlFor="vin-in">{t("VIN numurs")}</label>
      <div className="vin-row">
        <input
          id="vin-in" value={vin} maxLength={17} autoComplete="off" spellCheck={false} inputMode="text"
          placeholder="WVWZZZ1KZ8W123456" disabled={busy}
          onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
        />
        <button className="btn primary" disabled={!valid || busy}>{busy ? t("Pārbaudām…") : t("Sākt pārbaudi")}</button>
      </div>
      <small className={`vin-count${vin.length === 17 && !valid ? " err" : ""}`}>
        {vin.length}/17{bad ? ` · ${t("VIN nesatur burtus I, O un Q")}` : ""}
      </small>
      {valid && (
        <div className="vin-links">
          <b>{t("Atver avotos ar šo VIN")}</b>
          <div className="vin-link-grid">
            {SOURCES.map((x) => (
              <a key={x.name} href={x.url(vin)} target="_blank" rel="nofollow noopener noreferrer">
                <span>{x.name} ↗</span><small>{t(x.note)}</small>
              </a>
            ))}
          </div>
        </div>
      )}
      {busy && (
        <ol className="vin-steps" aria-live="polite">
          {STEPS.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{t(s)}</li>)}
        </ol>
      )}
      {err && <p className="err">{err}</p>}
    </form>
  );
}
