"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps } from "react";

// Leaflet strādā tikai pārlūkā
const ListingMap = dynamic(() => import("./listing-map").then((m) => m.ListingMap), {
  ssr: false,
  loading: () => <div className="map lmap loading" />,
});

/**
 * Kartes kodu un flīzes ielādējam tikai, kad karte tuvojas ekrānam (2026-12-19: datorā karte ielādējās uzreiz
 * un bremzēja galvenās bildes ielādi – LCP). Vieta rezervēta ar to pašu `.map.lmap` laukumu, lai lapa nelēkā.
 */
export function ListingMapLazy(props: ComponentProps<typeof ListingMap>) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || show) return;
    if (!("IntersectionObserver" in window)) return setShow(true);
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); }
    }, { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [show]);
  return show ? <ListingMap {...props} /> : <div ref={ref} className="map lmap loading" />;
}
