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

export async function loadMoreListings(flat: Record<string, string>, page: number) {
  const p = Math.max(2, Math.min(500, Math.floor(Number(page) || 2)));
  const raw: Record<string, string> = {};
  for (const [k, v] of Object.entries(flat ?? {})) if (typeof v === "string" && k.length < 20 && v.length < 4000) raw[k] = v;
  raw.page = String(p);
  const s = parseSearch(raw);
  const [user, result] = await Promise.all([getCurrentUser(), searchListings(s)]);
  const ids = result.rows.map((r) => r.id);
  const [also, evals, vzd, favs] = await Promise.all([
    alsoAt(result.rows).catch(soft("load-more", new Map())),
    priceEvals(ids).catch(soft("load-more", new Map())),
    vzdBadges(result.rows.filter((r) => r.kind === "property").map((r) => r.id)).catch(soft("load-more", new Map())),
    user ? favoriteIds(user.id, ids).catch(() => new Set<string>()) : Promise.resolve(new Set<string>()),
  ]);
  return {
    hasMore: p < result.pages,
    cards: (
      <>
        {result.rows.map((l) => (
          <ListingCard key={l.id} l={l} favorite={{ on: favs.has(l.id), loggedIn: Boolean(user) }} also={also.get(l.id)} evaluation={evals.get(l.id)} oldPrice={l.firstPrice} vzd={vzd.get(l.id)} compare />
        ))}
      </>
    ),
  };
}
