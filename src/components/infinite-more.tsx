"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { loadMoreListings } from "@/app/more-actions";

// Next klienta navigācija „Atpakaļ” = popstate (pilna pārlāde – performance navigation „back_forward”)
let lastPop = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { lastPop = Date.now(); });

const key = () => `vv-inf:${location.pathname}${location.search}`;
function readSaved(): { next: number; y: number } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(key()) ?? "null");
    return v && Number.isFinite(v.next) && Number.isFinite(v.y) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Ritinot uz leju, pievieno nākamās lapas sludinājumus tajā pašā sarakstā. Lapu saites (.pager) paliek meklētājiem.
 * Ielādēto lapu skaitu un ritināšanas vietu glabā sessionStorage: atgriežoties ar „Atpakaļ”, ielādē tās pašas
 * lapas vienā pieprasījumā un aizritina uz to pašu vietu.
 */
export function InfiniteMore({ flat, page, pages, initialIds = [] }: { flat: Record<string, string>; page: number; pages: number; initialIds?: string[] }) {
  const { t } = useT();
  const [chunks, setChunks] = useState<React.ReactNode[]>([]);
  const [next, setNext] = useState(page + 1);
  const [more, setMore] = useState(page < pages);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const restoring = useRef(false); // kamēr atjauno pēc „Atpakaļ”, automātiskā ielāde un saglabāšana apturēta
  const nextRef = useRef(next);
  nextRef.current = next;
  const seenIds = useRef(new Set(initialIds));
  const auto = next - page <= 10; // pēc 10 automātiskām lapām – ar pogu (lai var tikt līdz lapas apakšai)

  const fetchPages = useCallback(async (from: number, count: number) => {
    setBusy(true); setErr(false);
    try {
      const r = await loadMoreListings(flat, from, count, [...seenIds.current]);
      for (const id of r.ids) seenIds.current.add(id);
      setChunks((c) => [...c, <div key={from} style={{ display: "contents" }}>{r.cards}</div>]);
      setNext(r.next);
      setMore(r.hasMore);
      return true;
    } catch {
      setErr(true);
      return false;
    } finally {
      setBusy(false);
    }
  }, [flat]);

  const load = useCallback(() => { if (!busy && more) void fetchPages(next, 1); }, [busy, more, next, fetchPages]);

  // atgriešanās ar „Atpakaļ”: tās pašas lapas un tā pati vieta
  useEffect(() => {
    const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    const back = Date.now() - lastPop < 4000 || nav?.type === "back_forward";
    const saved = back ? readSaved() : null;
    if (!saved || saved.next <= page + 1) return;
    restoring.current = true;
    try { history.scrollRestoration = "manual"; } catch {}
    let cancelled = false;
    (async () => {
      const ok = await fetchPages(page + 1, Math.min(10, saved.next - page - 1));
      if (cancelled) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (ok) window.scrollTo(0, saved.y);
        setTimeout(() => { restoring.current = false; }, 400);
      }));
    })();
    return () => { cancelled = true; restoring.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // saglabā stāvokli (ritinot un aizejot)
  useEffect(() => {
    let tm: ReturnType<typeof setTimeout> | null = null;
    const save = () => {
      if (restoring.current) return;
      try { sessionStorage.setItem(key(), JSON.stringify({ next: nextRef.current, y: Math.round(window.scrollY) })); } catch {}
    };
    const onScroll = () => { if (!tm) tm = setTimeout(() => { tm = null; save(); }, 250); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    document.addEventListener("click", save, true); // pirms pārejas uz sludinājumu
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("click", save, true);
      if (tm) clearTimeout(tm);
    };
  }, []);

  useEffect(() => {
    if (page > 1) return; // no vidus lapas (?page=3) saites „Iepriekšējā” paliek
    document.documentElement.classList.add("inf-on");
    return () => document.documentElement.classList.remove("inf-on");
  }, [page]);
  useEffect(() => {
    if (!auto || !more || err || busy || !ref.current) return;
    // arī tad, ja ātri aizritināts garām (sentinel jau virs ekrāna)
    const io = new IntersectionObserver((e) => { if (!restoring.current && (e[0].isIntersecting || e[0].boundingClientRect.bottom < 0)) load(); }, { rootMargin: "800px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [auto, more, err, busy, load]);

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
