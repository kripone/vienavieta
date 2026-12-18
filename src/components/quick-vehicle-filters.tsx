"use client";
// Ātrie auto filtri zem meklētāja (/auto un citas transporta lapas): Marka, Modelis,
// apaļā Filtri poga (atver pilno filtru paneli) un lielā poga „Meklēt N auto" ar
// dzīvo skaitu pēc izvēles. Markas/modeļi no tā paša /api/catalog kā pilnie filtri,
// skaits no /api/search/count — nekas nav izdomāts, viss no lapas pašas datiem.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { VehicleClass } from "@/lib/constants";

type Make = { id: number; name: string; popular: boolean; models: { id: number; name: string }[] };

export function QuickVehicleFilters({ flat, vc, total }: { flat: Record<string, string>; vc: VehicleClass; total: number }) {
  const { t, tp } = useT();
  const router = useRouter();
  const [makes, setMakes] = useState<Make[]>([]);
  const [makeId, setMakeId] = useState(flat.make ?? "");
  const [modelId, setModelId] = useState(flat.model ?? "");
  const [count, setCount] = useState(total);

  // ja URL mainās citur (paneļa „Notīrīt filtrus”, kategorijas maiņa), sinhronizē izvēli —
  // marka/modelis panelī vairs nav, tāpēc šis ir vienīgais veids, kā tos notīrīt
  useEffect(() => { setMakeId(flat.make ?? ""); setModelId(flat.model ?? ""); }, [flat.make, flat.model]); // eslint-disable-line react-hooks/exhaustive-deps
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let alive = true;
    fetch(`/api/catalog?class=${vc}`).then((r) => r.json()).then((d) => alive && setMakes(Array.isArray(d) ? d : [])).catch(() => {});
    return () => { alive = false; };
  }, [vc]);

  const make = makes.find((m) => String(m.id) === makeId);

  // dzīvais skaits izvēlētajai markai/modelim (pašreizējie pārējie filtri paliek spēkā)
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(flat)) if (v && !["page", "sort", "make", "model"].includes(k)) p.set(k, v);
      p.set("cat", "vehicle");
      p.set("vc", vc);
      if (makeId) p.set("make", makeId);
      if (modelId) p.set("model", modelId);
      fetch(`/api/search/count?${p}`).then((r) => r.json()).then((d) => {
        if (typeof d?.total === "number") setCount(d.total);
      }).catch(() => {});
    }, 300);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [makeId, modelId, vc]);

  function apply() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(flat)) if (v && !["page", "sort", "make", "model"].includes(k)) p.set(k, v);
    p.set("cat", "vehicle");
    p.set("vc", vc);
    if (makeId) p.set("make", makeId);
    if (modelId) p.set("model", modelId);
    router.push(p.toString() ? `/?${p}` : "/", { scroll: false });
  }

  return (
    <div className="quick-filters">
      <div className="quick-filters-row">
        <label className="quick-pick">
          <span>{t("Marka")}</span>
          <select value={makeId} aria-label={t("Marka")} onChange={(e) => { setMakeId(e.target.value); setModelId(""); }}>
            <option value="">{t("Jebkura")}</option>
            <optgroup label={t("Populārākās")}>{makes.filter((m) => m.popular).map((m) => <option key={`p${m.id}`} value={m.id}>{m.name}</option>)}</optgroup>
            <optgroup label={t("Visas markas")}>{makes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
          </select>
        </label>
        <label className="quick-pick">
          <span>{t("Modelis")}</span>
          <select value={modelId} aria-label={t("Modelis")} disabled={!make} onChange={(e) => setModelId(e.target.value)}>
            <option value="">{make ? t("Visi modeļi") : t("Vispirms marka")}</option>
            {make?.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <button type="button" className="quick-filters-btn" aria-label={t("Filtri")} title={t("Filtri")}
          onClick={() => window.dispatchEvent(new CustomEvent("vv:open-filters"))}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
            <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
          </svg>
        </button>
      </div>
      <button type="button" className="btn primary quick-apply" onClick={apply}>
        🔎 <span>{t("Meklēt")} {tp(count, "auto", "auto")}</span>
      </button>
    </div>
  );
}
