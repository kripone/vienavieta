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
