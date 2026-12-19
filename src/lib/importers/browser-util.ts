// Kopīgi Playwright iestatījumi ievākšanai (2026-12-19): serverim ir 1 CPU, un Chromium pārlūki fonā to noslogoja
// ~85–90 % visu diennakti, tāpēc lapas lēnas un DB savienojumi gaidīja (taimauti). Tāpēc:
// 1) bildes, fontus un video nelādējam (sīktēlu adreses ņemam no HTML), 2) Chromium procesiem zemākā prioritāte.
import { readdir, readFile } from "node:fs/promises";
import { setPriority } from "node:os";
import type { BrowserContext } from "playwright";

export const LEAN_ARGS = ["--disable-gpu", "--disable-extensions", "--disable-background-networking", "--mute-audio", "--no-first-run"];

/** Kontekstā bloķē smagos resursus (bildes, video, fontus) */
export async function leanContext<T extends BrowserContext>(ctx: T): Promise<T> {
  await ctx.route("**/*", (route) => {
    const type = route.request().resourceType();
    if (type === "image" || type === "media" || type === "font") return route.abort();
    return route.continue();
  });
  return ctx;
}

const reniced = new Set<number>();

/** Visiem Chromium procesiem (pārlūks + renderētāji) iestata zemāko prioritāti (Linux /proc) */
export async function reniceChromium() {
  if (process.platform !== "linux") return;
  let pids: string[];
  try { pids = (await readdir("/proc")).filter((x) => /^\d+$/.test(x)); } catch { return; }
  for (const p of pids) {
    const pid = Number(p);
    if (reniced.has(pid)) continue;
    try {
      const cmd = await readFile(`/proc/${p}/cmdline`, "utf8");
      if (!/chrom|headless_shell/i.test(cmd)) continue;
      setPriority(pid, 19);
      reniced.add(pid);
    } catch { /* process jau beidzies vai nav pieejams */ }
  }
  if (reniced.size > 5000) reniced.clear();
}

let started = false;
/** Ik 10 s pārbauda jaunos Chromium procesus (renderētāji rodas katrai lapai) */
export function startChromiumRenice() {
  if (started || process.platform !== "linux") return;
  started = true;
  setInterval(() => void reniceChromium().catch(() => {}), 10_000).unref();
}
