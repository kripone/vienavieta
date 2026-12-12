"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useT } from "@/i18n/client";

const I = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

/** Telefonā apakšā peldoša galvenā navigācija kā lietotnē: Sākums, Meklēt, Favorīti, Konts, Izvēlne. */
export function BottomNav() {
  const { t, lp, prefix } = useT();
  const pathname = usePathname() || "/";
  const path = prefix && pathname.startsWith(prefix) ? pathname.slice(prefix.length) || "/" : pathname;
  const active = (p: string) => path === p || (p !== "/" && path.startsWith(`${p}/`));
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 80 || y < lastY - 4) setCompact(false);
        else if (y > lastY + 4) setCompact(true);
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const search = (e: React.MouseEvent) => {
    const input = document.querySelector<HTMLInputElement>(".smart-text input, .smart input");
    if (!input) return;
    e.preventDefault();
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => input.focus({ preventScroll: true }), 350);
  };

  return (
    <nav className={`bottom-nav${compact ? " compact" : ""}`} aria-label={t("Galvenā izvēlne")}>
      <a href={lp("/")} className={active("/") ? "on" : ""} aria-current={active("/") ? "page" : undefined}>
        <I><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></I>
        <span>{t("Sākums")}</span>
      </a>
      <a href={lp("/")} onClick={search}>
        <I><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></I>
        <span>{t("Meklēt")}</span>
      </a>
      <a href={lp("/favoriti")} className={active("/favoriti") ? "on" : ""} aria-current={active("/favoriti") ? "page" : undefined}>
        <I><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6.1a5 5 0 1 1 7.5 6.5Z" /></I>
        <span>{t("Favorīti")}</span>
      </a>
      <a href={lp("/profils")} className={active("/profils") ? "on" : ""} aria-current={active("/profils") ? "page" : undefined}>
        <I><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>
        <span>{t("Konts")}</span>
      </a>
      <button type="button" onClick={() => window.dispatchEvent(new Event("vv-open-menu"))} aria-label={t("Izvēlne")}>
        <I><path d="M4 7h16M4 12h16M4 17h16" /></I>
        <span>{t("Izvēlne")}</span>
      </button>
    </nav>
  );
}
