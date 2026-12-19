"use client";
import { useT } from "@/i18n/client";
import { Ill } from "./ill";
import { useEffect, useRef, useState } from "react";

type Photo = { id: string; url: string; thumbUrl: string };

export function Gallery({ photos: all, title, placeholder, source, fallback }: { photos: Photo[]; title: string; placeholder: string; source?: string; fallback?: string | null }) {
  const { t } = useT();
  // placeholder: SVG ilustrācija no src/lib/illustrations.ts
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const touchX = useRef<number | null>(null);
  // citu portālu bildes var būt noņemtas avotā (piem. autoplius 410) → tās paslēpjam, nevis rādām tukšu rāmi
  const [bad, setBad] = useState<string[]>([]);
  const ok = bad.length ? all.filter((p) => !bad.includes(p.id)) : all;
  // visas galerijas bildes avotā noņemtas → saraksta sīktēls (tas parasti ir svaigāks)
  const photos = !ok.length && all.length && fallback && !bad.includes("fb") ? [{ id: "fb", url: fallback, thumbUrl: fallback }] : ok;
  const root = useRef<HTMLDivElement>(null);
  // kļūda var notikt pirms hidratācijas (onError vēl nav piesaistīts) → pārbaudām jau ielādētās
  useEffect(() => {
    root.current?.querySelectorAll<HTMLImageElement>("img[data-pid]").forEach((im) => {
      if (im.complete && im.naturalWidth === 0) drop(im.dataset.pid!);
    });
  }, []);
  const drop = (id: string) => setBad((b) => (b.includes(id) ? b : [...b, id]));
  const n = photos.length;
  useEffect(() => {
    if (i >= n && n > 0) setI(n - 1);
  }, [i, n]);
  const go = (d: number) => setI((x) => (x + d + n) % n);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full, n]);

  if (!photos.length || !photos[Math.min(i, n - 1)]) return <div className="gal-main empty"><Ill svg={placeholder} /></div>;
  const cur = photos[Math.min(i, n - 1)];
  return (
    <div className="gal" ref={root} onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
      <div className="gal-main">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={cur.id} data-pid={cur.id} src={cur.url} alt={`${title}, bilde ${i + 1} no ${n}`} onError={() => drop(cur.id)} onClick={() => setFull(true)} style={{ cursor: "zoom-in" }} fetchPriority={i === 0 ? "high" : undefined} decoding="async" />
        {/* citu portālu bildes ielādējas no to servera – avota norāde obligāta */}
        {source && <span className="ext-credit">Foto: {source}</span>}
        {n > 1 && (
          <>
            <button type="button" className="gal-nav prev" onClick={() => go(-1)} aria-label={t("Iepriekšējā bilde")}>‹</button>
            <button type="button" className="gal-nav next" onClick={() => go(1)} aria-label={t("Nākamā bilde")}>›</button>
            <span className="gal-count">{i + 1} / {n}</span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="gal-strip">
          {photos.map((p, j) => (
            <button type="button" key={p.id} aria-current={j === i} onClick={() => setI(j)} aria-label={`Bilde ${j + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-pid={p.id} src={p.thumbUrl} alt="" loading="lazy" onError={() => drop(p.id)} />
            </button>
          ))}
        </div>
      )}
      {full && (
        <div
          className="gal-full"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setFull(false)}
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cur.url} alt={`${title}, bilde ${i + 1} no ${n}`} onError={() => drop(cur.id)} onClick={(e) => e.stopPropagation()} />
          {source && <span className="ext-credit">Foto: {source}</span>}
          <button type="button" className="gal-full-close" onClick={() => setFull(false)} aria-label={t("Aizvērt")}>✕</button>
          {n > 1 && (
            <>
              <button type="button" className="gal-nav prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label={t("Iepriekšējā bilde")}>‹</button>
              <button type="button" className="gal-nav next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label={t("Nākamā bilde")}>›</button>
              <span className="gal-count">{i + 1} / {n}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
