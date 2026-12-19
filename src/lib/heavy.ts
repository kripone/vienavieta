// Smago papildvaicājumu (skaitītāji, cenu analītika, tirgus pārskats) ierobežotājs (2026-12-19).
// DB ir maza (1 GB RAM, sludinājumu tabula ~500 MB nesader kešā) – ja vienlaikus palaiž daudzus pilnas tabulas
// skaitītājus (piem. roboti pārmeklē filtru kombinācijas), visi gaida uz disku minūtēm un savienojumu baseins izsīkst.
// Ja jau notiek HEAVY_MAX šādi vaicājumi, jaunais netiek palaists – lapa rāda rezultātus bez papildstatistikas.
let inFlight = 0;
export const HEAVY_MAX = Number(process.env.HEAVY_MAX ?? 3);

export async function heavy<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  if (inFlight >= HEAVY_MAX) return fallback;
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
  }
}

// Rinda meklēšanas pamatvaicājumiem (2026-12-19): lapas ID un kopskaits ir vajadzīgi (nevar izlaist), bet pēc
// restarta tukšā kešā roboti un iesildīšana palaida desmitiem vienlaicīgu skaitītāju, kas aizņēma visus
// DB savienojumus – arī lētie vaicājumi (sludinājuma lapa) vairs nedabūja savienojumu. Rindā gaidošs
// pieprasījums savienojumu neaizņem; vienlaikus izpildās ≤ SEARCH_DB_MAX.
export const SEARCH_DB_MAX = Number(process.env.SEARCH_DB_MAX ?? 6);
let running = 0;
const waiting: (() => void)[] = [];
export async function queued<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= SEARCH_DB_MAX) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
