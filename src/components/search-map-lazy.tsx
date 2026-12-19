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
// Kartes kodu sākam lejupielādēt jau tad, kad šis modulis ielādējas (paralēli lapas hidratācijai), nevis tikai pēc tās.
const loadMap = () => import("./search-map");
if (typeof window !== "undefined" && !window.matchMedia("(max-width: 560px)").matches) {
  void loadMap();
  // Google flīžu sesiju un savienojumu sagatavojam jau tagad (pirmajam apmeklētājam tas ir vēl viens pieprasījums pirms flīzēm)
  if (GOOGLE_KEY) {
    preconnect("https://tile.googleapis.com", { crossOrigin: "anonymous" });
    void googleSession("roadmap").catch(() => {});
  }
}
const SearchMap = dynamic(() => loadMap().then((m) => m.SearchMap), {
  ssr: false,
  loading: () => <MapLoading />,
});

const MOBILE = "(max-width: 560px)";

/**
 * Datorā karte ielādējas uzreiz. Telefonā tā aizņemtu pirmo ekrānu un būtu lēnākais elements (LCP),
 * tāpēc tur rādām pogu un karti ielādējam tikai pēc pieskāriena (vai uzreiz, ja meklēšanā ir zona).
 * Kurš variants redzams pirms JS, nosaka CSS (.map-gate), lai lapa nelēkā.
 * Datorā auto lapās (closable) karti var aizvērt ar „Aizvērt karti” — tad paliek tikai
 * „Rādīt karti” poga, un to nospiežot karte atveras no jauna.
 */
export function SearchMapLazy(props: ComponentProps<typeof SearchMap> & { closable?: boolean }) {
  const { t } = useT();
  const { closable, ...mapProps } = props;
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(!!props.zone);
  // Datorā (auto lapās) karti var aizvērt — tad tā neaizņem vietu un paliek tikai „Rādīt karti” poga.
  // Telefonā aizvēršanas pogas nav, tāpēc šis stāvoklis tur nekad neiestājas.
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (open || !window.matchMedia(MOBILE).matches) setShow(true);
  }, [open]);
  const closeMap = () => setClosed(true);
  const reopenMap = () => { setClosed(false); setOpen(true); };
  return (
    <div className={`map-gate${open ? " open" : ""}${closed ? " closed" : ""}`}>
      {(!open || closed) && (
        <button type="button" className="map-open" onClick={reopenMap}>
          <span className="mo-ico" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></svg>
          </span>
          <span className="mo-txt">
            <b>{t("Rādīt karti")}</b>
            <small>{t("Uzzīmē apgabalu un redzi, kas tur pārdošanā")}</small>
          </span>
          <span className="mo-go" aria-hidden="true">→</span>
        </button>
      )}
      <div className="map-slot">{show && !closed ? <SearchMap {...mapProps} onClose={closable ? closeMap : undefined} /> : <MapLoading />}</div>
    </div>
  );
}
