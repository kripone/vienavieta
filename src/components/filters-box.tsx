"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";

/** Filtru bloks.
 *  Telefonā: aizvērts panelis lapā (atver ar „Filtri” pogu), lai uzreiz redzami rezultāti;
 *  virsraksts izskatās kā poga ar ikonu un norādi „Atvērt” / „Aizvērt”.
 *  Datorā: panelis ir sānu panelis (drawer) no labās malas VIRUS lapai — aizvērts
 *  sludinājumu lapa ir pilnā platumā, nevis pastāvīgi sašaurināta; atver ar „Filtri”
 *  pogu (apaļo ātros filtros vai rezultātu joslā), aizver ar virsrakstu vai Escape. */
export function FiltersBox({ active, children }: { active: number; children: React.ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const desktop = () => window.matchMedia("(min-width: 901px)").matches;
    // Filtri poga: atver paneli; telefonā paritina līdz tam, datorā panelis izbrauc no labās malas
    const open = () => {
      if (!ref.current) return;
      ref.current.open = true;
      if (!desktop()) ref.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && desktop() && ref.current?.open) ref.current.open = false;
    };
    window.addEventListener("vv:open-filters", open);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("vv:open-filters", open); window.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <details ref={ref} className="filters-box">
      <summary>
        <svg className="fb-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
        </svg>
        <span className="fb-label">{t("Filtri")}</span>
        {active > 0 && <span className="fb-count">{active}</span>}
        <span className="fb-hint fb-open">{t("Atvērt")} ▾</span>
        <span className="fb-hint fb-close">{t("Aizvērt")} ✕</span>
      </summary>
      {children}
    </details>
  );
}

/** „Filtri” poga rezultātu joslā — redzama tikai datorā, kur filtru panelis ir sānu panelis
 *  un telefonā redzamā „Filtri” poga (MobileTools) ir paslēpta. */
export function FiltersOpenButton({ active }: { active: number }) {
  const { t } = useT();
  return (
    <button
      type="button"
      className="btn d-filters"
      onClick={() => window.dispatchEvent(new CustomEvent("vv:open-filters"))}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
        <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
      </svg>
      <span>{t("Filtri")}</span>
      {active > 0 && <span className="fb-count">{active}</span>}
    </button>
  );
}
