"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

/**
 * Telefonā: „Kārtot” pa kreisi, „Filtri” pa labi.
 * Ritinot uz leju josla paslēpjas, ritinot uz augšu parādās zem galvenes (kā AutoTrader).
 */
export function MobileTools({ active, sort, view }: { active: number; sort: React.ReactNode; view?: React.ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const top = ref.current?.offsetTop ?? 0;
        const isStuck = y > top + 80;
        setStuck(isStuck);
        if (!isStuck || y < lastY - 4) setVisible(true);
        else if (y > lastY + 4) setVisible(false);
        lastY = y;
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div ref={ref} className={`m-tools${stuck ? " stuck" : ""}${visible ? " visible" : ""}`}>
      <label className="m-sort">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
        </svg>
        {sort}
      </label>
      {view && <div className="m-view">{view}</div>}
      <button
        type="button"
        className="m-filters"
        onClick={() => {
          const d = document.querySelector<HTMLDetailsElement>(".filters-box");
          if (!d) return;
          d.open = !d.open;
          if (d.open) d.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
        </svg>
        {t("Filtri")}
        {active > 0 && <span className="fb-count">{active}</span>}
      </button>
    </div>
  );
}
