"use client";
import { useT } from "@/i18n/client";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentProps } from "react";
import { preconnect } from "react-dom";
import { GOOGLE_KEY, googleSession } from "@/lib/google-tiles";

/** Kamēr kartes kods ielādējas: tā pati rīkjosla un kartes laukums (bez „Ielādē…” teksta), lai lapa nelēkā un neizskatās „iesprūdusi”. */
function MapLoading() {
  const { t } = useT();
  return (
    <div className="mapwrap">
      <div className="maptools">
        <span className="btn small primary draw-btn" aria-hidden="true"><span>✏️</span> {t("Uzzīmē apgabalu")}</span>
        <span className="pts-toggle fine" aria-hidden="true"><input type="checkbox" disabled /> {t("Rādīt punktus kartē")}</span>
      </div>
      <div className="map-box"><div className="map loading" aria-busy="true" aria-label={t("Sludinājumu karte")} /></div>
    </div>
  );
}

// Leaflet strādā tikai pārlūkā, tāpēc karti ielādējam bez servera renderēšanas.
// Kartes kodu lejupielādējam tikai tad, kad apmeklētājs karti atver — pēc noklusējuma
// tā ir aizvērta, tāpēc pirmā ielāde ir ātrāka un neviens nelejupielādē karti velti.
const loadMap = () => import("./search-map");
const SearchMap = dynamic(() => loadMap().then((m) => m.SearchMap), {
  ssr: false,
  loading: () => <MapLoading />,
});

const MOBILE = "(max-width: 560px)";

/**
 * Datorā karte pēc noklusējuma ir AIZVĒRTA — redzama tikai aicinošā atvēršanas poga
 * („Atrodi auto / īpašumu kartē”), un karti atver tikai tas, kam tā vajadzīga.
 * Izņēmums: ja meklēšanā jau ir zona (URL), karte rādās uzreiz, lai zona būtu redzama.
 * Telefonā karte tāpat ielādējas tikai pēc pieskāriena (vai uzreiz, ja ir zona).
 * Kurš variants redzams pirms JS, nosaka CSS (.map-gate), lai lapa nelēkā.
 * Atvērtu karti var aizvērt ar „Aizvērt karti” — tad tā neaizņem vietu un paliek
 * tikai atvēršanas poga, un to nospiežot karte atveras no jauna.
 */
export function SearchMapLazy(props: ComponentProps<typeof SearchMap> & { closable?: boolean; vehicle?: boolean }) {
  const { t } = useT();
  const { closable, vehicle, ...mapProps } = props;
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(!!props.zone);
  // Aizvērta pēc noklusējuma (ja vien URL nav zona). Telefonā šis stāvoklis neko
  // nemaina: tur karte tāpat rādās tikai pēc pieskāriena, un aizvēršanas pogas nav.
  const [closed, setClosed] = useState(() => !!closable && !props.zone);
  useEffect(() => {
    if (open || !window.matchMedia(MOBILE).matches) setShow(true);
  }, [open]);
  const closeMap = () => setClosed(true);
  const reopenMap = () => {
    // Kartes kodu un Google flīžu sesiju sagatavojam tikai tagad — pirmajā atvēršanā.
    void loadMap();
    if (GOOGLE_KEY) {
      preconnect("https://tile.googleapis.com", { crossOrigin: "anonymous" });
      void googleSession("roadmap").catch(() => {});
    }
    setClosed(false);
    setOpen(true);
  };
  const expanded = open && !closed;
  return (
    <div className={`map-gate${open ? " open" : ""}${closed ? " closed" : ""}`}>
      {(!open || closed) && (
        <button type="button" className="map-open" onClick={reopenMap} aria-expanded={expanded}>
          <span className="mo-ico" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></svg>
          </span>
          <span className="mo-txt">
            <b>{t(vehicle ? "Atrodi auto kartē" : "Atrodi īpašumu kartē")}</b>
            <small>{t("Apvelc rajonu un redzi, kas tur pārdošanā")}</small>
          </span>
          <span className="mo-go" aria-hidden="true">→</span>
        </button>
      )}
      <div className="map-slot">{show && !closed ? <SearchMap {...mapProps} onClose={closable ? closeMap : undefined} /> : <MapLoading />}</div>
    </div>
  );
}
