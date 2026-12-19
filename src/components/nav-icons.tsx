// Galvenes ikonas (līnijas, 24×24, currentColor) – emoji vietā, lai izskatās vienādi visās ierīcēs.
const P = { viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const IcoMarket = () => <svg {...P}><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 6-6" /></svg>;
export const IcoDrops = () => <svg {...P}><path d="m3 7 6 6 4-4 8 8" /><path d="M21 10v7h-7" /></svg>;
export const IcoDeals = () => <svg {...P}><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>;
export const IcoValue = () => <svg {...P}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" /></svg>;
export const IcoHeart = () => <svg {...P}><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6.1a5 5 0 1 1 7.5 6.5Z" /></svg>;
export const IcoUser = () => <svg {...P}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
export const IcoList = () => <svg {...P}><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>;
export const IcoFlag = () => <svg {...P}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>;
export const IcoShield = () => <svg {...P}><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6L12 3Z" /><path d="m9 12 2 2 4-4" /></svg>;

// Kartīšu parametru ikonas (mazas, 14 px)
const S = { ...P, width: 14, height: 14 } as const;
export const MI = {
  year: <svg {...S}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>,
  km: <svg {...S}><path d="M12 14l4-4" /><path d="M3.3 17a9 9 0 1 1 17.4 0" /><circle cx="12" cy="14" r="1" /></svg>,
  fuel: <svg {...S}><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10" /><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3" /></svg>,
  battery: <svg {...S}><rect x="2" y="7" width="17" height="10" rx="2" /><path d="M22 11v2M6 11v2M10 11v2M14 11v2" /></svg>,
  range: <svg {...S}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>,
  gear: <svg {...S}><circle cx="6" cy="6" r="2" /><circle cx="12" cy="6" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="12" cy="18" r="2" /><path d="M6 8v8M12 8v8M18 8v4H6" /></svg>,
  body: <svg {...S}><path d="M5 17H3v-5l2-5h11l4 5h1v5h-2" /><circle cx="7.5" cy="17" r="2" /><circle cx="16.5" cy="17" r="2" /><path d="M9.5 17h5" /></svg>,
  type: <svg {...S}><path d="M3 21h18M5 21V7l7-4 7 4v14" /><path d="M9 21v-6h6v6" /></svg>,
  area: <svg {...S}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h4M3 15h4M9 3v4M15 3v4" /></svg>,
  rooms: <svg {...S}><path d="M14 21V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v17M3 21h18M14 4h4a1 1 0 0 1 1 1v16" /><path d="M10 12v.01" /></svg>,
  land: <svg {...S}><path d="M12 22V12M7 12a5 5 0 0 1 10 0c0 3-2 5-5 5s-5-2-5-5Z" /></svg>,
  deal: <svg {...S}><path d="M7 7h.01M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" /></svg>,
  pin: <svg {...S}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  time: <svg {...S}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
};
