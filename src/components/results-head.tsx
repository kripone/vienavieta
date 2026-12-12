"use client";
import { useEffect, useRef, useState } from "react";

/** Datorā rezultātu josla: ritinot uz leju paslēpjas, ritinot uz augšu parādās. */
export function ResultsHead({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const stuck = (ref.current?.getBoundingClientRect().top ?? 999) <= 72;
        if (!stuck || y < lastY - 4) setVisible(true);
        else if (y > lastY + 4) setVisible(false);
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return <div ref={ref} className={`results-head${visible ? "" : " head-hidden"}`} id="rezultati">{children}</div>;
}
