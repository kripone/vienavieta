"use client";
// Ātrie īpašumu filtri zem meklētāja (īpašumu lapas): Darījuma veids, Vieta,
// apaļā Filtri poga (atver pilno filtru paneli) un lielā poga „Meklēt N īpašumu" ar
// dzīvo skaitu pēc izvēles. Darījuma veidi no DEALS, vietas no tā paša
// regionOptions kā pilnie filtri, skaits no /api/search/count — nekas nav
// izdomāts, viss no lapas pašas datiem.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { DEAL_LABEL, DEALS } from "@/lib/constants";
import type { RegionOption } from "./listing-form";
import { LocationCombobox, type LocChoice } from "./location-search";

// „loc" panelī var būt vairākas vērtības („p:1,p:2") — ātrā izvēle ir viena vieta,
// tāpēc vairākas vērtības gadījumā rāda pirmo, bet neko nemaina, līdz
// apmeklētājs izvēlas pats (tad viena izvēle aizstāj visas).
const firstLoc = (v: string) => v.split(",")[0] ?? "";

export function QuickPropertyFilters({ flat, regions, total }: { flat: Record<string, string>; regions: RegionOption[]; total: number }) {
  const { t, tp } = useT();
  const router = useRouter();
  const [deal, setDeal] = useState(flat.deal ?? "");
  const [loc, setLoc] = useState(firstLoc(flat.loc ?? ""));
  const [locTouched, setLocTouched] = useState(false);
  const [count, setCount] = useState(total);

  // ja URL mainās citur (paneļa „Notīrīt filtrus”, kategorijas maiņa, darījums/vieta
  // pašā filtru panelī), sinhronizē izvēli — abas vietas raksta tos pašus parametrus
  useEffect(() => { setDeal(flat.deal ?? ""); setLoc(firstLoc(flat.loc ?? "")); setLocTouched(false); }, [flat.deal, flat.loc]); // eslint-disable-line react-hooks/exhaustive-deps
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Nekustamais īpašums ir tikai Latvijā (kā pilnie filtri)
  const lvRegions = regions.filter((r) => r.country === "LV");

  // vietas izvēle ar ierakstīšanu: tās pašas vērtības ("", "g:pieriga",
  // "r:id", "p:id") kā <select> līdz šim, tikai meklējamas
  const locChoices: LocChoice[] = [
    { value: "", label: t("Visa Latvija") },
    { value: "g:pieriga", label: t("Rīgas rajons (Pierīga)") },
    ...lvRegions.flatMap((r) => [
      { value: `r:${r.regionId}`, label: r.kind === "city" ? t("Visa {r}", { r: r.region }) : t("Viss {r}", { r: r.region }), group: r.region },
      ...r.places.map((pl) => ({ value: `p:${pl.id}`, label: pl.name, group: r.region })),
    ]),
  ];

  // dzīvais skaits izvēlētajam darījumam un vietai (pašreizējie pārējie filtri paliek spēkā)
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(flat)) if (v && !["page", "sort", "deal", "loc"].includes(k)) p.set(k, v);
      p.set("cat", "property");
      if (deal) p.set("deal", deal);
      const locParam = locTouched ? loc : (flat.loc ?? "");
      if (locParam) p.set("loc", locParam);
      fetch(`/api/search/count?${p}`).then((r) => r.json()).then((d) => {
        if (typeof d?.total === "number") setCount(d.total);
      }).catch(() => {});
    }, 300);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal, loc, locTouched]);

  function apply() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(flat)) if (v && !["page", "sort", "deal", "loc"].includes(k)) p.set(k, v);
    p.set("cat", "property");
    if (deal) p.set("deal", deal);
    const locParam = locTouched ? loc : (flat.loc ?? "");
    if (locParam) p.set("loc", locParam);
    router.push(p.toString() ? `/?${p}` : "/", { scroll: false });
  }

  return (
    <div className="quick-filters">
      <div className="quick-filters-row">
        <label className="quick-pick">
          <span>{t("Darījuma veids")}</span>
          <select value={deal} aria-label={t("Darījuma veids")} onChange={(e) => setDeal(e.target.value)}>
            <option value="">{t("Jebkurš")}</option>
            {DEALS.map((d) => <option key={d} value={d}>{t(DEAL_LABEL[d])}</option>)}
          </select>
        </label>
        <label className="quick-pick">
          <span>{t("Vieta")}</span>
          <LocationCombobox
            value={loc}
            choices={locChoices}
            label={t("Vieta")}
            placeholder={t("Meklēt vietu…")}
            onChange={(v) => { setLoc(v); setLocTouched(true); }}
          />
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
        🔎 <span>{t("Meklēt")} {tp(count, "īpašums", "īpašumi")}</span>
      </button>
    </div>
  );
}
