"use client";
import { useT } from "@/i18n/client";
import { useState } from "react";
import { VIEW_COOKIE, VIEW_COOKIE_M, type ListView, type MobileView } from "@/lib/constants";

/** Slēdzis „Režģis / Saraksts” virs rezultātiem (datorā). Izvēli atceras sīkdatnē. */
export function ViewToggle({ initial }: { initial: ListView }) {
  const { t } = useT();
  const [view, setView] = useState<ListView>(initial);

  function pick(v: ListView) {
    setView(v);
    document.cookie = `${VIEW_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
    document.querySelectorAll(".list.results-list").forEach((el) => el.classList.toggle("grid", v === "grid"));
  }

  return (
    <div className="view-toggle" role="group" aria-label={t("Skats")}>
      <button type="button" aria-pressed={view === "grid"} onClick={() => pick("grid")}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
        {t("Režģis")}
      </button>
      <button type="button" aria-pressed={view === "list"} onClick={() => pick("list")}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        {t("Saraksts")}
      </button>
    </div>
  );
}

/** Telefonā: „Lielās kartītes / Režģis (2 kolonnas)”. Izvēli atceras atsevišķā sīkdatnē (datora izvēle netiek mainīta). */
export function MobileViewToggle({ initial }: { initial: MobileView }) {
  const { t } = useT();
  const [view, setView] = useState<MobileView>(initial);

  function pick(v: MobileView) {
    setView(v);
    document.cookie = `${VIEW_COOKIE_M}=${v}; path=/; max-age=31536000; samesite=lax`;
    document.querySelectorAll(".list.results-list").forEach((el) => el.classList.toggle("m2", v === "grid"));
  }

  return (
    <div className="view-toggle m-toggle" role="group" aria-label={t("Skats")}>
      <button type="button" aria-pressed={view === "big"} onClick={() => pick("big")} aria-label={t("Lielās kartītes")}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 4h14v7H5zM5 14h14v6H5z" /></svg>
      </button>
      <button type="button" aria-pressed={view === "grid"} onClick={() => pick("grid")} aria-label={t("Režģis")}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
      </button>
    </div>
  );
}
