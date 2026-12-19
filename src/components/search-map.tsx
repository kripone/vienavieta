"use client";
import { useT } from "@/i18n/client";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import Supercluster from "supercluster";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GOOGLE_KEY } from "@/lib/google-tiles";
import { MAP_EXAMPLE_ZONE, mapZoneParam } from "@/lib/constants";
import { addGoogleLayers, STREETS_ATTR } from "./map-layers";

type Point = [string, number, number, 1 | 2, number, string];

const STREETS = process.env.NEXT_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SATELLITE = process.env.NEXT_PUBLIC_MAP_SATELLITE_URL || "";
const SATELLITE_ATTR = process.env.NEXT_PUBLIC_MAP_SATELLITE_ATTRIBUTION || "";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = new Intl.NumberFormat("lv-LV");
/** Punkts (n = 1) vai servera rūtiņa ar sludinājumu skaitu (n > 1, bez id). */
type Props = { n: number; id: string; kind: 1 | 2; price: number; title: string };
type MapData = { total: number; points?: Point[]; cells?: [number, number, number][] };
/** Skaits burbulī: 150, 2,5k, 12k. */
const short = (n: number) => (n < 1000 ? String(n) : n < 10000 ? `${(Math.floor(n / 100) / 10).toString().replace(".", ",")}k` : `${Math.floor(n / 1000)}k`);
/** Līdz cik sludinājumiem vienā adresē izklāj punktus; virs tā rāda sarakstu. */
const SPREAD_MAX = 24;
const popupHtml = (p: Props) => `<a href="/sludinajumi/${p.id}" style="font-weight:700">${esc(p.title)}</a><br>${fmt.format(p.price)} €`;

/** Punktu slānis (izvēles) ielādējas tikai no šīs tālummaiņas: visu valsti punktos nekad neprasām. */
const POINTS_MIN_ZOOM = 11;
const EXAMPLE_ZONE = MAP_EXAMPLE_ZONE;
const zoneParam = mapZoneParam;
// v2: agrāk padoms tika paslēpts arī pēc zīmēšanas; tagad tikai pēc „Skaidrs”, tāpēc vecā atzīme neder
const HINT_KEY = "vv-tip:map-draw2";

/** Vienkāršo zīmēto līniju: atstāj punktus, kas ir vismaz `min` pikseļu attālumā. */
function simplify(pts: L.Point[], min = 8) {
  const out: L.Point[] = [];
  for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) >= min) out.push(p);
  return out;
}

/**
 * Meklēšanas karte kā rīks „uzzīmē, kur gribi, un redzi, kas tur ir”:
 * noklusējumā bez punktiem (ātra, nepārblīvēta); galvenā darbība – uzzīmēt apgabalu (zona filtrē sarakstu);
 * pirmajā reizē padoms ar piemēra zonu; punkti – izvēles slānis tikai redzamajam laukumam pēc pietuvināšanas.
 */
export function SearchMap({ query, zone, zoneTotal, onClose }: { query: string; zone?: string; zoneTotal?: number; onClose?: () => void }) {
  const { t, tp, lp } = useT();
  const home = lp("/"); // saglabā valodas prefiksu (/en, /ru, /lt)
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const zoneLayer = useRef<L.Polygon | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const [showPoints, setShowPoints] = useState(false);
  const [zoom, setZoom] = useState(6);
  /** Padomu paslēpj uz visiem laikiem tikai „Skaidrs”; zīmēšanas laikā un ar zonu tas vienkārši nav redzams. */
  const [dismissed, setDismissed] = useState(true);
  const hint = !dismissed && !zone && !drawing;
  const [exampleN, setExampleN] = useState<number | null>(null);
  const [ptsLoading, setPtsLoading] = useState(false);
  const exampleLayer = useRef<L.Polygon | null>(null);
  const closeHint = () => {
    try { localStorage.setItem(HINT_KEY, "1"); } catch {}
    setDismissed(true);
  };

  // punktu rādiuss pēc tālummaiņas: tālu mazi (lai karte redzama), tuvu lielāki
  const radiusFor = (z: number) => (z >= 15 ? 7 : z >= 12 ? 5.5 : z >= 9 ? 4 : 3);

  // kartes izveide
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { center: [56.0, 24.0], zoom: 6, minZoom: 6, maxZoom: 18, zoomControl: true, worldCopyJump: false, renderer: L.canvas() });
    if (GOOGLE_KEY) addGoogleLayers(m);
    else {
      const streets = L.tileLayer(STREETS, { attribution: STREETS_ATTR, maxZoom: 19 }).addTo(m);
      if (SATELLITE) {
        const sat = L.tileLayer(SATELLITE, { attribution: SATELLITE_ATTR, maxZoom: 19 });
        L.control.layers({ "Karte": streets, "Satelīts": sat }, {}, { position: "topright" }).addTo(m);
      }
    }
    m.setMaxBounds([[53.3, 19.5], [58.8, 29.5]]); // Latvija un Lietuva
    markers.current = L.layerGroup().addTo(m);
    // izklātie vienas adreses punkti: SVG slānis virs burbuļiem, lai uz tiem var uzspiest
    m.createPane("spider").style.zIndex = "650";
    spiderRenderer.current = L.svg({ pane: "spider" });
    spider.current = L.layerGroup().addTo(m);
    m.on("zoomend", () => setZoom(m.getZoom()));
    map.current = m;
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // punkti: tuvu esošie apvienoti burbulī ar skaitu; tuvinot sadalās pa sludinājumiem
  const index = useRef<Supercluster<Props> | null>(null);
  const spider = useRef<L.LayerGroup | null>(null);
  /** true, ja serveris atdevis rūtiņu kopsavilkumu, nevis atsevišķus punktus */
  const cells = useRef(false);
  const spiderRenderer = useRef<L.Renderer | null>(null);
  const draw = useRef<() => void>(() => {});
  useEffect(() => {
    const m = map.current;
    if (!m || !markers.current) return;
    // punktu slānis izslēgts (noklusējums): neko neprasām serverim
    if (!showPoints) { markers.current.clearLayers(); spider.current?.clearLayers(); setCount(null); return; }
    let alive = true;
    // Vienā adresē vairāki sludinājumi: izklāj punktus aplī (līdz 8) vai spirālē ap burbuli, lai katram var uzspiest.
    // Ja to ir ļoti daudz, rāda sarakstu.
    const spread = (lat: number, lon: number, leaves: Supercluster.PointFeature<Props>[], n: number) => {
      const sg = spider.current;
      if (!sg) return;
      sg.clearLayers();
      if (n > SPREAD_MAX) {
        const shown = leaves.slice(0, 12);
        L.popup({ maxHeight: 240 }).setLatLng([lat, lon])
          .setContent(shown.map((l) => `<div style="margin-bottom:6px">${popupHtml(l.properties)}</div>`).join("") + `<div style="margin-top:6px;color:#5d6475">${esc(t("un vēl {n}", { n: n - shown.length }))}</div>`).openOn(m);
        return;
      }
      const c = m.latLngToLayerPoint([lat, lon]);
      leaves.forEach((l, i) => {
        // aplis: vienāds leņķis; spirāle: rādiuss aug ar katru punktu
        const circle = leaves.length <= 8;
        const a = circle ? (2 * Math.PI * i) / leaves.length - Math.PI / 2 : i * 0.75;
        const r = circle ? 38 : 30 + i * 4.2;
        const ll = m.layerPointToLatLng(L.point(c.x + r * Math.cos(a), c.y + r * Math.sin(a)));
        L.polyline([[lat, lon], ll], { color: "#24304a", weight: 1, opacity: 0.55, interactive: false, renderer: spiderRenderer.current ?? undefined }).addTo(sg);
        L.circleMarker(ll, { radius: 8, weight: 2, color: "#fff", fillColor: l.properties.kind === 1 ? "#2f5fa8" : "#2f8a64", fillOpacity: 1, className: "spider-pt", bubblingMouseEvents: false, renderer: spiderRenderer.current ?? undefined })
          .bindPopup(popupHtml(l.properties), { autoPan: false }).addTo(sg);
      });
    };
    const closeSpread = () => spider.current?.clearLayers();
    m.on("zoomstart", closeSpread);
    m.on("click", closeSpread);
    draw.current = () => {
      const g = markers.current, idx = index.current;
      if (!g || !idx) return;
      g.clearLayers();
      const b = m.getBounds().pad(0.2), z = Math.round(m.getZoom());
      const bubble = (lat: number, lon: number, n: number, onClick: () => void) => {
        const size = n < 10 ? 28 : n < 100 ? 34 : n < 1000 ? 40 : 48;
        // krāsa pēc apjoma: jo vairāk sludinājumu, jo „karstāks” burbulis
        const heat = n < 10 ? 0 : n < 100 ? 1 : n < 1000 ? 2 : 3;
        L.marker([lat, lon], { icon: L.divIcon({ className: `mcluster heat${heat}`, html: `<span style="width:${size}px;height:${size}px">${short(n)}</span>`, iconSize: [size, size] }), keyboard: false }).addTo(g).on("click", onClick);
      };
      for (const c of idx.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], z)) {
        const [lon, lat] = c.geometry.coordinates;
        const cp = c.properties as Supercluster.ClusterProperties & Props;
        if (!cp.cluster && cp.n === 1) {
          L.circleMarker([lat, lon], { radius: radiusFor(z) + 1.5, weight: 1.5, color: "#fff", fillColor: cp.kind === 1 ? "#2f5fa8" : "#2f8a64", fillOpacity: 0.95 }).bindPopup(popupHtml(cp)).addTo(g);
          continue;
        }
        // servera rūtiņa (daudz sludinājumu): tuvinot serveris atdos sīkāku dalījumu
        if (!cp.cluster) { bubble(lat, lon, cp.n, () => m.setView([lat, lon], Math.min(m.getMaxZoom(), z + 2))); continue; }
        bubble(lat, lon, cp.n, () => {
          const to = idx.getClusterExpansionZoom(cp.cluster_id);
          if (cells.current) { m.setView([lat, lon], Math.min(m.getMaxZoom(), Math.max(to, z + 2))); return; }
          if (to <= m.getMaxZoom() && z < m.getMaxZoom()) { m.setView([lat, lon], Math.max(to, z + 1)); return; }
          spread(lat, lon, idx.getLeaves(cp.cluster_id, SPREAD_MAX + 1), cp.n);
        });
      }
    };
    // dati redzamajam laukumam: pēc katras kustības pieprasa serverim (īsti skaiti arī tad, ja sludinājumu ir tūkstošiem)
    let seq = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      const my = ++seq;
      // tālu (visa valsts / reģions) punktus neprasām: pārāk daudz un pārklājas
      if (m.getZoom() < POINTS_MIN_ZOOM) { markers.current?.clearLayers(); index.current = null; setCount(null); return; }
      const b = m.getBounds().pad(0.25), z = Math.round(m.getZoom());
      const view = `b=${b.getWest().toFixed(4)},${b.getSouth().toFixed(4)},${b.getEast().toFixed(4)},${b.getNorth().toFixed(4)}&z=${z}`;
      setPtsLoading(true);
      fetch(`/api/search/points?${query ? `${query}&` : ""}${view}`).then((r) => r.json()).then((d: MapData) => {
        if (!alive || my !== seq) return;
        setPtsLoading(false);
        setCount(d.total);
        cells.current = !d.points;
        const feature = (lat: number, lon: number, properties: Props) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [lon, lat] }, properties });
        index.current = new Supercluster<Props, { n: number }>({ radius: 84, maxZoom: 18, minPoints: 2, map: (p) => ({ n: p.n }), reduce: (acc, p) => { acc.n += p.n; } }).load(
          d.points
            ? d.points.map(([id, lat, lon, kind, price, title]) => feature(lat, lon, { n: 1, id, kind, price, title }))
            : (d.cells ?? []).map(([lat, lon, n]) => feature(lat, lon, { n, id: "", kind: 1, price: 0, title: "" }))) as unknown as Supercluster<Props>;
        draw.current();
      }).catch(() => { if (my === seq) setPtsLoading(false); });
    };
    load();
    const onMove = () => { clearTimeout(timer); timer = setTimeout(load, 200); };
    m.on("moveend", onMove);
    return () => { alive = false; clearTimeout(timer); m.off("moveend", onMove); m.off("zoomstart", closeSpread); m.off("click", closeSpread); closeSpread(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, showPoints]);

  // pirmā apmeklējuma padoms ar piemēra zonu (tikai bez zīmētas zonas)
  useEffect(() => {
    let seen = false;
    try { seen = !!localStorage.getItem(HINT_KEY); } catch {}
    setDismissed(seen);
  }, []);
  useEffect(() => {
    const m = map.current;
    exampleLayer.current?.remove();
    exampleLayer.current = null;
    if (!m || !hint || zone) return;
    const poly = L.polygon(EXAMPLE_ZONE, { color: "#2f5fa8", weight: 2, dashArray: "6 6", fillOpacity: 0.1, interactive: false }).addTo(m);
    exampleLayer.current = poly;
    m.fitBounds(poly.getBounds(), { padding: [40, 40], maxZoom: 13 });
    let alive = true;
    fetch(`/api/search/count?${query ? `${query}&` : ""}zone=${encodeURIComponent(zoneParam(EXAMPLE_ZONE))}`)
      .then((r) => r.json()).then((d: { total: number }) => { if (alive) setExampleN(d.total); }).catch(() => {});
    return () => { alive = false; poly.remove(); };
  }, [hint, zone, query]);

  function applyZone(z: string) {
    const params = new URLSearchParams(query);
    params.set("zone", z);
    params.delete("page");
    router.push(`${home}${home.endsWith("/") ? "" : "/"}?${params}`, { scroll: false });
  }

  // zona no URL
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    zoneLayer.current?.remove();
    zoneLayer.current = null;
    const pts = zone ? zone.split(";").map((p) => p.split(",").map(Number) as [number, number]) : [];
    if (pts.length >= 3) {
      zoneLayer.current = L.polygon(pts, { color: "#9e3039", weight: 2.5, dashArray: "7 5", fillOpacity: 0.12 }).addTo(m);
      m.fitBounds(zoneLayer.current.getBounds(), { padding: [20, 20] });
    }
  }, [zone]);

  useEffect(() => { setTimeout(() => map.current?.invalidateSize(), 50); }, [full]);

  // zonas zīmēšana ar peli vai pirkstu
  useEffect(() => {
    const m = map.current;
    if (!m || !drawing) return;
    const el = m.getContainer();
    m.dragging.disable();
    m.scrollWheelZoom.disable();
    let pts: L.Point[] = [];
    let line: L.Polyline | null = null;
    const pos = (e: PointerEvent) => m.mouseEventToContainerPoint(e as unknown as MouseEvent);
    const down = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      pts = [pos(e)];
      line = L.polyline([], { color: "#9e3039", weight: 2.5 }).addTo(m);
    };
    const move = (e: PointerEvent) => {
      if (!line) return;
      pts.push(pos(e));
      line.addLatLng(m.containerPointToLatLng(pts[pts.length - 1]));
    };
    const up = () => {
      if (!line) return;
      line.remove();
      line = null;
      const s = simplify(pts);
      setDrawing(false);
      if (s.length < 3) return;
      let ll = s.map((p) => m.containerPointToLatLng(p));
      while (ll.length > 60) ll = ll.filter((_, i) => i % 2 === 0);
      applyZone(ll.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";"));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.style.cursor = "crosshair";
    el.style.touchAction = "none";
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.style.cursor = "";
      el.style.touchAction = "";
      m.dragging.enable();
      m.scrollWheelZoom.enable();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing, query, router]);

  function clearZone() {
    const params = new URLSearchParams(query);
    params.delete("zone");
    params.delete("page");
    router.push(params.toString() ? `${home}${home.endsWith("/") ? "" : "/"}?${params}` : home, { scroll: false });
  }

  const vehicles = /(^|&)cat=vehicle(&|$)/.test(query);
  return (
    <div className={`mapwrap${full ? " full" : ""}`}>
      <div className="maptools">
        <button type="button" className={`btn small${drawing ? "" : " primary"} draw-btn`} onClick={() => setDrawing((d) => !d)}>
          {drawing ? t("Atcelt zīmēšanu") : <><span aria-hidden="true">✏️</span> {zone ? t("Zīmēt no jauna") : t("Uzzīmē apgabalu")}</>}
        </button>
        {zone && <button type="button" className="btn small" onClick={clearZone}>✕ {t("Notīrīt zonu")}</button>}
        <label className="pts-toggle fine">
          <input type="checkbox" checked={showPoints} onChange={(e) => setShowPoints(e.target.checked)} /> {t("Rādīt punktus kartē")}
        </label>
        <button type="button" className="btn small" onClick={() => setFull((f) => !f)}>{full ? `✕ ${t("Aizvērt")}` : `⤢ ${t("Lielā karte")}`}</button>
        {onClose && <button type="button" className="btn small map-close-btn" onClick={onClose}>✕ {t("Aizvērt karti")}</button>}
      </div>
      {zone && zoneTotal != null && (
        <div className="zone-sum">
          <b>{t("Šajā zonā: {n}", { n: tp(zoneTotal, "sludinājums", "sludinājumi") })}</b>
          <a href="#rezultati" className="fine">{t("Skatīt sarakstu")} ↓</a>
        </div>
      )}
      {showPoints && zoom >= POINTS_MIN_ZOOM && ptsLoading && <p className="fine pts-note">{t("Ielādē punktus…")}</p>}
      {showPoints && zoom < POINTS_MIN_ZOOM && <p className="fine pts-note">{t("Pietuvini karti, lai redzētu punktus")}</p>}
      {showPoints && zoom >= POINTS_MIN_ZOOM && count === 0 && vehicles && (
        <p className="fine pts-note">{t("· ss.com auto sarakstā vieta nav norādīta, tāpēc tie kartē nav redzami")}</p>
      )}
      <div className="map-box">
        {drawing && <div className="drawhint">{t("Velc ar peli vai pirkstu ap vajadzīgo vietu")}</div>}
        {hint && (
          <div className="map-hint" role="note">
            <p><b>{t(vehicles ? "Apvelc rajonu, kurā meklē auto." : "Apvelc rajonu, kurā meklē īpašumu.")}</b></p>
            <p className="fine">
              {t("Piemērs: Rīgas centrs")}
              {" – "}{exampleN != null ? t("šajā zonā ir {n}", { n: tp(exampleN, "sludinājums", "sludinājumi") }) : "…"}
            </p>
            <div className="map-hint-btns">
              <button type="button" className="btn small primary" onClick={() => setDrawing(true)}>✏️ {t("Uzzīmē apgabalu")}</button>
              <button type="button" className="btn small" onClick={() => applyZone(zoneParam(EXAMPLE_ZONE))}>{t("Rādīt šo zonu")}</button>
              <button type="button" className="btn small" onClick={closeHint}>{t("Skaidrs")}</button>
            </div>
          </div>
        )}
        <div ref={box} className="map" role="application" aria-label={t("Sludinājumu karte")} />
      </div>
    </div>
  );
}

