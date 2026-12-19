// Salonu sludinājumu galerijas (lietotājs 2026-12-19: „mainām noteikumus, atveram bildes”).
// mollerauto.lv un bravo-auto.lv sarakstā dod tikai vienu sīktēlu, tāpēc katra sludinājuma lapu atveram
// VIENREIZ (detail_checked_at) un nolasām tikai galerijas bilžu adreses → remote_photos. Bildes neglabājam –
// pārlūks tās ielādē no salona servera. Parasts HTTP (abiem nav bot aizsardzības), lēni (DEALER_PHOTOS.delayMs).
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEALER_PHOTOS, SS_PHOTOS_MAX } from "../constants";

const { listings } = schema;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

const uniq = (a: string[]) => [...new Set(a)].slice(0, SS_PHOTOS_MAX);

/** Galerijas adreses no sludinājuma lapas HTML (eksportēts testiem). */
export function parseDealerPhotos(source: string, url: string, html: string): string[] {
  if (source === "mollerauto.lv") {
    // Magento galerijas JSON: "full":"https:\/\/mollerauto.lv\/media\/catalog\/product\/cache\/…"
    return uniq([...html.matchAll(/"full":"(https:\\\/\\\/mollerauto\.lv\\\/media\\\/catalog\\\/product\\\/[^"]+)"/g)].map((m) => m[1].replace(/\\\//g, "/")));
  }
  if (source === "bravo-auto.lv") {
    // azureedge CDN, 1500×1000 webp; tikai šī auto bildes (kods adreses beigās, piem. t-000000000000000002)
    const code = url.match(/([a-z]-\d{6,})\/?$/i)?.[1];
    const all = [...html.matchAll(/https:\/\/[a-z0-9.-]+\.azureedge\.net\/[^"'\s)]+_15001000\.webp/g)].map((m) => m[0]);
    return uniq(code ? all.filter((u) => u.includes(`_${code}_`)) : all);
  }
  return [];
}

export function dealerPhotosEnabled() {
  return process.env.DEALER_PHOTOS !== "off";
}

/** Viena porcija: sludinājumi bez galerijas, kuru lapa vēl nav atvērta. */
export async function fillDealerPhotos(limit = DEALER_PHOTOS.batch) {
  const rows = await db
    .select({ id: listings.id, source: listings.source, url: listings.externalUrl })
    .from(listings)
    .where(and(inArray(listings.source, [...DEALER_PHOTOS.sources]), eq(listings.status, "active"), isNull(listings.detailCheckedAt), sql`cardinality(${listings.remotePhotos}) = 0`))
    .limit(limit);
  const res = { checked: 0, withPhotos: 0, errors: 0 };
  for (const r of rows) {
    if (!r.url) continue;
    try {
      const resp = await fetch(r.url, { headers: { "User-Agent": UA, "Accept-Language": "lv" }, signal: AbortSignal.timeout(30_000) });
      const photos = resp.ok ? parseDealerPhotos(r.source, r.url, await resp.text()) : [];
      await db.update(listings).set({ remotePhotos: photos, detailCheckedAt: new Date() }).where(eq(listings.id, r.id));
      res.checked++;
      if (photos.length) res.withPhotos++;
    } catch {
      res.errors++;
    }
    await new Promise((x) => setTimeout(x, DEALER_PHOTOS.delayMs));
  }
  return res;
}
