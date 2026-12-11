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
