"use client";
// Brīvā teksta meklēšana (→ /mekle) un attāluma / brauciena laika zona no adreses (→ /api/zone → parametrs `zone`).
// Secība rindā: lauks, tad pa vidu atsevišķa mikrofona poga, un Meklēt poga PĒDĒJĀ:
// nospied mikrofonu, ierunā, un ierunātais teksts tiek ielikts laukā un meklēšana sākas pati
// (transkripcija caur /api/chat/transcribe, kā AI čatā).
// `compact` (auto lapās): lauks šaurāks un īsāks vietturis, lai rinda ir kompakta.
// `ai`: datorā rindas galā rāda „Jautā AI” pogu, kas izvērš/sakļauj AI kartīti zem meklētāja
// (notikums "vv:toggle-ai-card"); telefonā poga ir paslēpta ar CSS.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { MicIcon } from "./ai-chat";

const MIN = [5, 10, 15, 20, 30, 45];
const KM = [1, 2, 5, 10, 20, 50];

export function SmartSearch({ flat, action, compact, ai }: { flat: Record<string, string>; action: string; compact?: boolean; ai?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const zl = (flat.zl ?? "").split("|");
  const [addr, setAddr] = useState(flat.zone && zl[3] ? zl[3] : "");
  const [range, setRange] = useState(flat.zone && zl[0] ? `${zl[0]}:${zl[1]}` : "min:15");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState(flat.tq ?? "");
  const [listening, setListening] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [micErr, setMicErr] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  // AI kartītes stāvoklis: sinhronizējas ar kartīti caur to pašu notikumu
  // (kartītes ✕ poga arī sūta "vv:toggle-ai-card" ar detail: false)
  useEffect(() => {
    const onToggle = (e: Event) => {
      const next = (e as CustomEvent<boolean | undefined>).detail;
      setAiOpen((cur) => (typeof next === "boolean" ? next : !cur));
    };
    window.addEventListener("vv:toggle-ai-card", onToggle);
    return () => window.removeEventListener("vv:toggle-ai-card", onToggle);
  }, []);
  const toggleAi = () => window.dispatchEvent(new CustomEvent("vv:toggle-ai-card", { detail: !aiOpen }));
  const formRef = useRef<HTMLFormElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setMicOk(typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined");
  }, []);

  async function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    setMicErr("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMicErr(t("Mikrofons nav pieejams — atļauj to pārlūka iestatījumos un pamēģini vēlreiz."));
      return;
    }
    streamRef.current = stream;
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      setListening(false);
      recRef.current = null;
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (blob.size < 800) return; // pārāk īss/tukšs ieraksts — neko nesūtām
      setBusy(true);
      try {
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
        const res = await fetch("/api/chat/transcribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ audio: btoa(bin), mimeType: blob.type }),
        });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok || !data.text) {
          setMicErr(data.error || t("Neizdevās saklausīt — pamēģini vēlreiz."));
        } else {
          setQ(data.text);
          // ierunātais teksts laukā, tad meklēšana pati sākas
          setTimeout(() => formRef.current?.requestSubmit(), 100);
        }
      } catch {
        setMicErr(t("Savienojuma kļūda — pamēģini vēlreiz."));
      } finally {
        setBusy(false);
      }
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function apply(coords?: { lat: number; lon: number }) {
    if (!coords && !addr.trim()) return setError(t("Ieraksti adresi."));
    setBusy(true);
    setError("");
    try {
      const [unit, value] = range.split(":");
      const q = new URLSearchParams({ unit, value, ...(coords ? { lat: String(coords.lat), lon: String(coords.lon) } : { addr: addr.trim() }) });
      const r = await fetch(`/api/zone?${q}`);
      if (r.status === 404) return setError(t("Adresi neatradām. Pamēģini ar ielu un pilsētu, piem. „Brīvības iela 100, Rīga”."));
      if (!r.ok) return setError(t("Neizdevās aprēķināt zonu. Mēģini vēlreiz."));
      const d = (await r.json()) as { zone: string; label: string; approx: boolean };
      const p = new URLSearchParams(Object.entries(flat).filter(([k]) => !["page", "zone", "zl"].includes(k)));
      p.set("zone", d.zone);
      p.set("zl", [unit, value, d.approx ? "1" : "0", (d.label || (coords ? t("mana atrašanās vieta") : addr.trim())).replace(/\|/g, " ").slice(0, 80)].join("|"));
      router.push(`/?${p}`, { scroll: false });
    } catch {
      setError(t("Neizdevās aprēķināt zonu. Mēģini vēlreiz."));
    } finally {
      setBusy(false);
    }
  }
  function here() {
    if (!navigator.geolocation) return setError(t("Pārlūks neatbalsta atrašanās vietas noteikšanu."));
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => apply({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => { setBusy(false); setError(t("Neizdevās noteikt atrašanās vietu. Ieraksti adresi.")); },
      { timeout: 10000 },
    );
  }

  return (
    <div className={`smart${compact ? " compact" : ""}`}>
      <form className="smart-text" action={action} method="get" role="search" ref={formRef}>
        <span className="smart-field">
          <input name="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} aria-label={t("Raksti, ko meklē")}
            placeholder={compact ? t("Raksti, ko meklē") : t("Raksti, ko meklē: „dīzeļa universālis līdz 6000 € ar automātu” vai „3 istabu dzīvoklis Rīgas centrā”")} />
        </span>
        {micOk && (
          <button type="button" className={`btn smart-mic-btn${listening ? " listening" : ""}`} onClick={toggleMic}
            aria-label={t("Runāt")} title={t("Runāt — nospied un ierunā, ko meklē")}>
            <MicIcon />
          </button>
        )}
        <button className="btn primary">🔎 <span>{t("Meklēt")}</span></button>
        {ai && (
          <button type="button" className={`btn smart-ai-btn${aiOpen ? " on" : ""}`} onClick={toggleAi}
            aria-expanded={aiOpen} aria-label={t("Jautā AI asistentam")} title={t("Jautā AI asistentam")}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.9L12 16.5l-1.8-4.9L5 9.7l5.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
            <span>{t("Jautā AI")}</span>
          </button>
        )}
      </form>
      {listening && <p className="err">{t("Klausos… runā tagad, tad nospied vēlreiz, lai beigtu.")}</p>}
      {micErr && <p className="err">{micErr}</p>}
      <details className="smart-near" open={Boolean(flat.zone && flat.zl)}>
        <summary>📍 {t("Attālums vai brauciena laiks no adreses")}</summary>
        <div className="smart-near-row">
          <input value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }}
            placeholder={t("Darba vai mājas adrese, piem. Brīvības iela 100, Rīga")} aria-label={t("Adrese")} maxLength={150} />
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t("Attālums")}>
            <optgroup label={t("Brauciens ar auto")}>{MIN.map((m) => <option key={m} value={`min:${m}`}>{t("līdz {n} min", { n: m })}</option>)}</optgroup>
            <optgroup label={t("Rādiuss")}>{KM.map((k) => <option key={k} value={`km:${k}`}>{t("līdz {n} km", { n: k })}</option>)}</optgroup>
          </select>
          <button type="button" className="btn primary" disabled={busy} onClick={() => apply()}>{t("Rādīt")}</button>
          <button type="button" className="btn" disabled={busy} onClick={here} title={t("Mana atrašanās vieta")}>◎ <span className="hide-sm">{t("Mana atrašanās vieta")}</span></button>
        </div>
        {error && <p className="err">{error}</p>}
      </details>
    </div>
  );
}
