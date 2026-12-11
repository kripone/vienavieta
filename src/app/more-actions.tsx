"use server";
// Bezgalīgā ritināšana meklēšanā: nākamās lapas kartītes kā servera komponenti (sirsniņas, salīdzināšana u.c. strādā).
import { ListingCard } from "@/components/listing-card";
import { alsoAt } from "@/lib/dedupe";
import { favoriteIds } from "@/lib/favorites";
import { priceEvals } from "@/lib/price-eval";
import { parseSearch, searchListings } from "@/lib/search";
import { getCurrentUser } from "@/lib/session";
import { vzdBadges } from "@/lib/vzd";
import { soft } from "@/lib/errors";

/** Lapas no `page` līdz `page + count - 1` (count ≤ 10 – atgriežoties ar „Atpakaļ”, ielādē visas reizē). */
export async function loadMoreListings(flat: Record<string, string>, page: number, count = 1, exclude: string[] = []) {
  const p = Math.max(2, Math.min(500, Math.floor(Number(page) || 2)));
  const n = Math.max(1, Math.min(10, Math.floor(Number(count) || 1)));
  const raw: Record<string, string> = {};
  for (const [k, v] of Object.entries(flat ?? {})) if (typeof v === "string" && k.length < 20 && v.length < 4000) raw[k] = v;
  const [user, results] = await Promise.all([
    getCurrentUser(),
    Promise.all(Array.from({ length: n }, (_, i) => searchListings(parseSearch({ ...raw, page: String(p + i) })))),
  ]);
  const excluded = new Set((Array.isArray(exclude) ? exclude : []).filter((id) => typeof id === "string").slice(0, 500));
  const rows = results.flatMap((r) => r.rows).filter((r) => !excluded.has(r.id));
  const pages = results[0]?.pages ?? 0;
  const ids = rows.map((r) => r.id);
  const [also, evals, vzd, favs] = await Promise.all([
    alsoAt(rows).catch(soft("load-more", new Map())),
    priceEvals(ids).catch(soft("load-more", new Map())),
    vzdBadges(rows.filter((r) => r.kind === "property").map((r) => r.id)).catch(soft("load-more", new Map())),
    user ? favoriteIds(user.id, ids).catch(() => new Set<string>()) : Promise.resolve(new Set<string>()),
  ]);
  const seen = new Set<string>();
  return {
    hasMore: p + n - 1 < pages,
    next: p + n,
    ids: [...new Set(rows.map((r) => r.id))],
    cards: (
      <>
        {rows.filter((l) => !seen.has(l.id) && seen.add(l.id)).map((l) => (
          <ListingCard key={l.id} l={l} favorite={{ on: favs.has(l.id), loggedIn: Boolean(user) }} also={also.get(l.id)} evaluation={evals.get(l.id)} oldPrice={l.firstPrice} vzd={vzd.get(l.id)} compare />
        ))}
      </>
    ),
  };
}
