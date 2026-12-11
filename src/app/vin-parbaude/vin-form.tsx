"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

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
      {busy && (
        <ol className="vin-steps" aria-live="polite">
          {STEPS.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{t(s)}</li>)}
        </ol>
      )}
      {err && <p className="err">{err}</p>}
    </form>
  );
}
