"use client";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";

/**
 * Kartītes bilžu karuselis (2026-12-19): virs vāka bildes rāda citu portālu galerijas nākamās bildes.
 * Telefonā – pavelk ar pirkstu, datorā – bultiņas (redzamas, uzbraucot ar peli). Bildes ielādē tikai, kad
 * lietotājs sāk šķirstīt (avota serveri lieki nenoslogojam). Pēdējā – „Skatīt visas N” (atver sludinājumu,
 * jo karuselis ir sludinājuma saites iekšā).
 */
export function CardPhotos({ photos, total, source }: { photos: string[]; total: number; source: string }) {
  const { t } = useT();
  const [i, setI] = useState(0); // 0 = vāka bilde (servera renderēta zem šī slāņa)
  const [reach, setReach] = useState(0); // tālākā redzētā bilde – ielādējam tikai līdz reach + 1
  const [armed, setArmed] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const more = total > photos.length + 1;
  const last = photos.length + (more ? 1 : 0); // indekss pēdējam slaidam („Skatīt visas”)
  const go = (d: number) => {
    setArmed(true);
    setI((x) => {
      const n = Math.min(last, Math.max(0, x + d));
      setReach((r) => Math.max(r, n));
      return n;
    });
  };
  const arm = () => {
    if (armed) return;
    setArmed(true);
  };
  const stop = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      className="cc"
      onPointerEnter={arm}
      onTouchStart={(e) => {
        arm();
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        swiped.current = false;
      }}
      onTouchEnd={(e) => {
        const s = touch.current;
        touch.current = null;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
      onClickCapture={(e) => {
        // pavilkšana nav klikšķis – sludinājumu neatveram
        if (swiped.current) {
          swiped.current = false;
          stop(e);
        }
      }}
    >
      {armed &&
        photos.slice(0, reach + 1).map((src, k) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src} className={`cc-img${i === k + 1 ? " on" : ""}`} src={src} alt="" decoding="async" />
        ))}
      {more && i === last && (
        <span className="cc-more">{t("Skatīt visas {n} bildes", { n: total })} →</span>
      )}
      {i > 0 && source && <span className="ext-credit cc-credit">Foto: {source}</span>}
      <span className="cc-n">{i === 0 ? `📷 ${total}` : `${Math.min(i + 1, total)}/${total}`}</span>
      {i > 0 && (
        <button type="button" className="cc-nav prev" aria-label={t("Iepriekšējā bilde")} onClick={(e) => { stop(e); go(-1); }}>‹</button>
      )}
      {i < last && (
        <button type="button" className="cc-nav next" aria-label={t("Nākamā bilde")} onClick={(e) => { stop(e); go(1); }}>›</button>
      )}
    </div>
  );
}
