"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { loadMoreListings } from "@/app/more-actions";

/** Ritinot uz leju, pievieno nākamās lapas sludinājumus tajā pašā sarakstā. Lapu saites (.pager) paliek meklētājiem. */
export function InfiniteMore({ flat, page, pages }: { flat: Record<string, string>; page: number; pages: number }) {
  const { t } = useT();
  const [chunks, setChunks] = useState<React.ReactNode[]>([]);
  const [next, setNext] = useState(page + 1);
  const [more, setMore] = useState(page < pages);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const auto = chunks.length < 10; // pēc 10 automātiskām lapām – ar pogu (lai var tikt līdz lapas apakšai)

  const load = useCallback(async () => {
    if (busy || !more) return;
    setBusy(true); setErr(false);
    try {
      const r = await loadMoreListings(flat, next);
      setChunks((c) => [...c, <div key={next} style={{ display: "contents" }}>{r.cards}</div>]);
      setNext((n) => n + 1);
      setMore(r.hasMore);
    } catch {
      setErr(true);
    }
    setBusy(false);
  }, [busy, more, flat, next]);

  useEffect(() => {
    if (page > 1) return; // no vidus lapas (?page=3) saites „Iepriekšējā” paliek
    document.documentElement.classList.add("inf-on");
    return () => document.documentElement.classList.remove("inf-on");
  }, [page]);
  useEffect(() => {
    if (!auto || !more || err || !ref.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) load(); }, { rootMargin: "800px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [auto, more, err, load]);

  return (
    <>
      {chunks}
      {more && (
        <div ref={ref} className="inf-more">
          {busy ? <span className="inf-spin" aria-label={t("Ielādē…")} /> : (err || !auto) && (
            <button type="button" className="btn" onClick={load}>{err ? t("Neizdevās ielādēt – mēģināt vēlreiz") : t("Rādīt vairāk")}</button>
          )}
        </div>
      )}
    </>
  );
}
