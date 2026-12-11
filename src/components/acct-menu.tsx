"use client";
import { useEffect, useRef, useState } from "react";

/** Konta izvēlne galvenē (datorā): poga ar ikonu, zem tās saraksts; aizveras ar klikšķi ārpusē vai Esc. */
export function AcctMenu({ label, title, children }: { label: React.ReactNode; title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="acct" ref={ref}>
      <button type="button" className="btn acct-btn" aria-expanded={open} aria-haspopup="menu" title={title} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {open && <div className="acct-pop" role="menu" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>{children}</div>}
    </div>
  );
}
