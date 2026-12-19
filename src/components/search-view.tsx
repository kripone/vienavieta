import { getT } from "@/i18n/server";
import { JsonLd } from "./json-ld";
import { Suspense } from "react";
import { FiltersBox, FiltersOpenButton } from "./filters-box";
import { ListingCard } from "./listing-card";
import { SaveSearchButton } from "./save-search-button";
import { SearchFilters } from "./search-filters";
import { SearchMapLazy } from "./search-map-lazy";
import { SortSelect } from "./sort-select";
import { MobileTools } from "./mobile-tools";
import { ResultsHead } from "./results-head";
import { InfiniteMore } from "./infinite-more";
import { MobileViewToggle, ViewToggle } from "./view-toggle";
import { HomeCategories } from "./home-categories";
import { AiCard } from "./ai-card";
import { TodayStats } from "./today-stats";
import { MarketOverview } from "./market-overview";
import { ModelInfo } from "./model-info";
import { sellSpeed } from "@/lib/sell-speed";
import { areaInfo } from "@/content/areas";
import { areaPriceStats } from "@/lib/area-stats";
import { VIEW_COOKIE, VIEW_COOKIE_M, type ListView, type MobileView } from "@/lib/constants";
import { cookies } from "next/headers";
import { SmartSearch } from "./smart-search";
import { QuickVehicleFilters } from "./quick-vehicle-filters";
import { QuickPropertyFilters } from "./quick-property-filters";
import { PriceInsights } from "./price-insights";
import { TypeStrip } from "./type-strip";
import { SeoMoreLinks } from "./seo-more-links";
import { VEHICLE_CLASS_LABEL, VEHICLE_CLASSES, type VehicleClass } from "@/lib/constants";
import { alsoAt } from "@/lib/dedupe";
import { priceEvals } from "@/lib/price-eval";
import { vzdBadges } from "@/lib/vzd";
import { favoriteIds } from "@/lib/favorites";
import { regionOptions } from "@/lib/listings";
import { describeSearch, priceInsights, parseSearch, searchListings, typeCounts, sourceCounts } from "@/lib/search";
import { getCurrentUser } from "@/lib/session";

import { formatNumber, formatPrice } from "@/lib/format";
import { INTL_LOCALE } from "@/i18n/core";
import { facetCounts, priceSummary, marketOverview } from "@/lib/search";
import { heavy } from "@/lib/heavy";
import { appBase, propertyHref, regionName, RIGA_DISTRICT, roomsSlug, vehicleHref, seoSlug, type Landing } from "@/lib/seo";
import { trTitle } from "@/i18n/content";
import { PROPERTY_PLURAL, PROPERTY_TYPES, type PropertyType } from "@/lib/constants";
import { soft } from "@/lib/errors";
import { Tip } from "@/components/tip";

export type SP = Record<string, string | string[] | undefined>;

/**
 * Meklēšanas lapa: "/" ar ?filtriem vai SEO lapa (landing) ar fiksētiem filtriem un savu virsrakstu.
 * Filtru maiņa vienmēr ved uz "/?…".
 */
export async function SearchView({ raw, landing }: { raw: SP; landing?: Landing }) {
  const { t, tp, lp, locale } = await getT();
  const jar = await cookies();
  const view: ListView = jar.get(VIEW_COOKIE)?.value === "list" ? "list" : "grid";
  const mView: MobileView = jar.get(VIEW_COOKIE_M)?.value === "big" ? "big" : "grid"; // telefonā noklusējumā režģis (lietotājs 2026-12-10)
  const s = parseSearch(raw);
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v) flat[k] = v;

  const stripMode = s.cat === "vehicle" && (s.vc ?? "car") === "car" ? "car" : s.cat === "property" && !s.ptype?.startsWith("g:") ? "home" : null;
  const wantInsights = s.page === 1 && (s.cat === "vehicle" || (s.cat === "property" && (s.deal === "sell" || s.deal === "rent")));
  const facetBy = landing?.facet === "make" || landing?.facet === "model" || landing?.facet === "region" ? landing.facet : null;
  // Visi no rezultātu rindām neatkarīgie vaicājumi iet paralēli (agrāk tie gāja pēc kārtas un krājās lēnās lapās)
  const speedP = landing?.model && s.page === 1 && s.make && s.model
    ? sellSpeed(s.make, s.model ?? null).catch(soft("search-view", null)) : Promise.resolve(null);
  const [user, searched, counts, srcCounts0, insights0, summary, facets, overview] = await Promise.all([
    getCurrentUser(),
    Promise.all([searchListings(s), regionOptions()]).catch((err) => {
      console.error("Meklēšana neizdevās:", err);
      return null;
    }),
    // papildstatistika caur `heavy` – pārslodzes brīdī netiek palaista (src/lib/heavy.ts)
    stripMode ? heavy(() => typeCounts(s), {} as Record<string, number>).catch(() => ({}) as Record<string, number>) : Promise.resolve({} as Record<string, number>),
    heavy(() => sourceCounts(s), [] as Awaited<ReturnType<typeof sourceCounts>>).catch(soft("search-view", [])),
    wantInsights ? heavy(() => priceInsights(s), null).catch(soft("search-view", null)) : Promise.resolve(null),
    landing ? heavy(() => priceSummary(s), null).catch(soft("search-view", null)) : Promise.resolve(null),
    facetBy ? heavy(() => facetCounts(s, facetBy), [] as Awaited<ReturnType<typeof facetCounts>>).catch(soft("search-view", [])) : Promise.resolve([]),
    landing && s.page === 1 ? heavy(() => marketOverview(s), null).catch(soft("search-view", null)) : Promise.resolve(null),
  ]);
  const speed = await speedP;
  const areaStats = landing?.area && s.page === 1 && s.deal === "sell" ? await areaPriceStats(landing.area.id).catch(soft("search-view", null)) : null;
  const result: Awaited<ReturnType<typeof searchListings>> | null = searched ? searched[0] : null;
  const regions: Awaited<ReturnType<typeof regionOptions>> = searched ? searched[1] : [];
  const srcCounts = result ? srcCounts0 : [];
  const insights = result ? insights0 : null;
  const ids = result ? result.rows.map((r) => r.id) : [];
  const [also, evals, vzd, favs] = result
    ? await Promise.all([
        alsoAt(result.rows).catch(soft("search-view", new Map())),
        priceEvals(ids).catch(soft("search-view", new Map())),
        vzdBadges(result.rows.filter((r) => r.kind === "property").map((r) => r.id)).catch(soft("search-view", new Map())),
        user ? favoriteIds(user.id, ids).catch(() => new Set<string>()) : Promise.resolve(new Set<string>()),
      ])
    : [new Map(), new Map(), new Map(), new Set<string>()];

  const heading = s.cat === "vehicle" ? t(VEHICLE_CLASS_LABEL[(s.vc ?? "car") as VehicleClass]) : s.cat === "property" ? t("Nekustamais īpašums") : Object.keys(flat).length === 0 && !landing ? t("Auto un nekustamā īpašuma sludinājumi Latvijā") : t("Visi sludinājumi");
  const pointsQuery = new URLSearchParams(Object.entries(flat).filter(([k]) => !["page", "sort", "zone"].includes(k))).toString();
  const pageHref = (n: number) => {
    if (landing) return n > 1 ? `${lp(landing.path)}?page=${n}` : lp(landing.path);
    const p = new URLSearchParams(flat);
    if (n > 1) p.set("page", String(n));
    else p.delete("page");
    return p.toString() ? `/?${p}` : "/";
  };
  // SEO lapām: kopsavilkums un iekšējās saites
  // mini analītika: tikai salīdzināmām cenām (transports vai īpašums ar zināmu darījumu), pirmajā lapā
  const facetHref = (f: { id: number; name: string }) =>
    facetBy === "make" ? vehicleHref(s.vc as VehicleClass, f.name)
    : facetBy === "model" ? `${landing!.path}/${seoSlug(f.name)}`
    : `${landing!.path}/${seoSlug(f.name)}`;

  return (
    <main className="wrap search">
      <div className="search-top">
        {/* kategorijas redzamas uzreiz, virs meklētāja */}
        <nav className="quick-cats" aria-label={t("Kategorija")}>
          <div className="seg full">
            {([["", "Visi"], ["vehicle", "Transports"], ["property", "Īpašumi"]] as const).map(([c, l]) => (
              <a key={c} href={lp(c === "vehicle" ? "/auto" : c === "property" ? "/ipasumi" : "/")} aria-current={(s.cat ?? "") === c ? "page" : undefined}>{t(l)}</a>
            ))}
          </div>
          {s.cat === "vehicle" && (
            <div className="quick-vc">
              {VEHICLE_CLASSES.map((c) => (
                <a key={c} href={vehicleHref(c) ? lp(vehicleHref(c)!) : `/?cat=vehicle&vc=${c}`} aria-current={(s.vc ?? "car") === c ? "page" : undefined}>{t(VEHICLE_CLASS_LABEL[c])}</a>
              ))}
            </div>
          )}
        </nav>
        <MobileTools active={Object.keys(flat).filter((k) => !["cat", "vc", "sort", "page"].includes(k)).length} sort={<Suspense><SortSelect value={s.sort} base={flat} /></Suspense>} view={<MobileViewToggle initial={mView} />} />
      </div>
      <section className="results">
        {landing && (
          <>
            <nav className="crumbs" aria-label={t("Ceļš")}>
              <a href={lp("/")}>VienāVietā</a>
              {landing.crumbs.map((c) => <span key={c.href}> › <a href={lp(c.href)}>{c.name}</a></span>)}
            </nav>
            <JsonLd data={{
              "@context": "https://schema.org", "@type": "BreadcrumbList",
              itemListElement: [{ name: "VienāVietā", href: "/" }, ...landing.crumbs].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${appBase()}${lp(c.href)}` })),
            }} />
          </>
        )}
        <SmartSearch flat={flat} action={lp("/mekle")} compact={s.cat === "vehicle"} ai={Boolean(process.env.GEMINI_API_KEY)} />
        {s.cat === "vehicle" && <QuickVehicleFilters flat={flat} vc={(s.vc ?? "car") as VehicleClass} total={result?.total ?? 0} />}
        {s.cat === "property" && <QuickPropertyFilters flat={flat} regions={regions} total={result?.total ?? 0} />}
        {/* „Jautā AI asistentam” — uzreiz zem meklēšanas, nevis zem rezultātiem */}
        {process.env.GEMINI_API_KEY && <AiCard />}
        {flat.tq && !landing && (
          <div className="tq-note">
            <p>🔎 <b>„{flat.tq}”</b></p>
            <p>{t("Sapratu")}: <b>{await describeSearch(s, { t, locale }).catch(() => "")}</b>. <span className="fine">{t("Filtri ir iestatīti pēc tava teksta; vari tos labot sadaļā „Filtri”.")}</span></p>
            {(flat.tn ?? "").split(",").filter(Boolean).map((n) => (
              <p key={n} className="fine">
                {n === "economy" ? t("„Ekonomisks” saprasts kā dzinējs līdz 2,0 l.") : t("„{x}”: citu portālu sludinājumos to nevar pārbaudīt, tāpēc pēc tā nav filtrēts.", { x: t(n.replace("unchecked:", "")) })}
              </p>
            ))}
            {flat.tu && <p className="fine">{t("Nesaprasti vārdi:")} {flat.tu}</p>}
          </div>
        )}
        {!landing && Object.keys(flat).length === 0 && <HomeCategories />}
        {stripMode && <TypeStrip mode={stripMode} flat={flat} counts={counts} />}
        <SearchMapLazy query={pointsQuery} zone={flat.zone} zoneTotal={flat.zone ? result?.total : undefined} closable vehicle={s.cat === "vehicle"} />
        {insights && <PriceInsights d={insights} flat={flat} rent={s.deal === "rent"} />}
        <ResultsHead>
          {landing ? <h1>{landing.h1}</h1> : <h1>{heading}</h1>}
          {result && <span className="count">{tp(result.total, "sludinājums", "sludinājumi")}</span>}
          <span className="grow" />
          <ViewToggle initial={view} />
          <span className="d-sort">
            <Suspense>
              <SortSelect value={s.sort} base={flat} />
            </Suspense>
          </span>
          <FiltersOpenButton active={Object.keys(flat).filter((k) => !["cat", "vc", "sort", "page"].includes(k)).length} />
        </ResultsHead>
        {landing && summary && summary.n > 0 && (
          // īss, datēts fakts: meklētāji un AI asistenti to var citēt kā atbildi
          <p className="facts">
            <time dateTime={new Date().toISOString().slice(0, 10)}>{new Date().toLocaleDateString(INTL_LOCALE[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Riga" })}</time>
            {": "}
            {tp(summary.n, "aktīvs sludinājums", "aktīvi sludinājumi")}
            {summary.median ? `, ${t("cenas mediāna {p}", { p: s.deal === "rent" ? `${formatNumber(summary.median)} ${t("€/mēn.")}` : formatPrice(summary.median) })}` : ""}
            {summary.sqm && s.deal === "sell" ? `, ${t("kvadrātmetra cenas mediāna {p} €/m²", { p: formatNumber(summary.sqm) })}` : ""}
            {summary.sqm && s.deal === "rent" ? `, ${t("īres mediāna {p} €/m² mēnesī", { p: String(summary.sqm).replace(".", ",") })}` : ""}
            {insights && insights.drops > 0 ? `. ${t("Pēdējās 30 dienās cena samazināta {n}", { n: tp(insights.drops, "sludinājumam", "sludinājumiem") })}${insights.dropPct != null ? ` (${t("vidēji −{p}%", { p: String(insights.dropPct).replace(".", ",") })})` : ""}` : ""}
            {". "}
            <a href={lp("/dati")}>{t("Kā skaitām")}</a>
          </p>
        )}
        <Suspense>
          <SaveSearchButton loggedIn={Boolean(user)} filters={flat} />
        </Suspense>
        {s.zone && (() => {
          const [unit, value, approx, label] = (flat.zl ?? "").split("|");
          if (!label) return <p className="zone-note">{t("Rāda tikai sludinājumus iezīmētajā zonā.")}</p>;
          return (
            <p className="zone-note">
              📍 {unit === "min" ? t("Rāda sludinājumus līdz {n} min braucienā ar auto no: {a}", { n: value, a: label }) : t("Rāda sludinājumus līdz {n} km no: {a}", { n: value, a: label })}
              {approx === "1" ? ` (${t("aptuveni, pēc attāluma")})` : ""}. {t("Transportam vieta ir zināma tikai pilsētas vai pagasta līmenī.")}
            </p>
          );
        })()}
        {!result ? (
          <div className="notice">
            Neizdevās pieslēgties datubāzei. Pārbaudi, vai tā darbojas (<code>docker compose up -d</code>).
          </div>
        ) : result.rows.length === 0 ? (
          <div className="notice">{t("Nekas neatbilst izvēlētajiem filtriem. Pamēģini paplašināt meklēšanu.")}</div>
        ) : (
          <>
            <div className={`list results-list${view === "grid" ? " grid" : ""}${mView === "grid" ? " m2" : ""}`}>
              {result.rows.map((l, i) => (
                <ListingCard key={l.id} l={l} priority={i === 0} favorite={{ on: favs.has(l.id), loggedIn: Boolean(user) }} also={also.get(l.id)} evaluation={evals.get(l.id)} oldPrice={l.firstPrice} vzd={vzd.get(l.id)} compare />
              ))}
              {result.pages > s.page && <InfiniteMore key={JSON.stringify(flat)} flat={flat} page={s.page} pages={result.pages} initialIds={result.rows.map((l) => l.id)} />}
            </div>
            {/* pamācība zem rezultātiem (nenobīda sarakstu pēc ielādes) */}
            <Tip id="search-v1" steps={[
              { icon: "🔔", title: "Saglabā meklēšanu", text: "Paziņosim par jauniem sludinājumiem ar šiem filtriem – e-pastā vai telefonā." },
              { icon: "⇄", title: "Salīdzini blakus", text: "Atzīmē ⇄ pie līdz 4 sludinājumiem un salīdzini tos vienā tabulā." },
            ]} />
            {result.pages > 1 && (
              <nav className="pager" aria-label={t("Lapas")}>
                {s.page > 1 && <a className="btn small" href={pageHref(s.page - 1)}>{t("‹ Iepriekšējā")}</a>}
                <span className="fine">
                  {t("{n}. lapa no {m}", { n: s.page, m: result.pages })}
                </span>
                {s.page < result.pages && <a className="btn small" href={pageHref(s.page + 1)}>{t("Nākamā ›")}</a>}
              </nav>
            )}
          </>
        )}
        {!landing && Object.keys(flat).length === 0 && <TodayStats />}
        {landing && (
          <div className="seo-box">
            <p>
              {landing.about}{" "}
              {summary && summary.n > 0 && (
                <>
                  {tp(summary.n, "sludinājums", "sludinājumi")}
                  {summary.median ? `, ${t("cenas mediāna {p}", { p: s.deal === "rent" ? `${formatNumber(summary.median)} ${t("€/mēn.")}` : formatPrice(summary.median) })}` : ""}.
                </>
              )}{" "}
              {t("Salīdzini cenas, skaties cenu vēsturi un saņem paziņojumus par jauniem sludinājumiem.")}
            </p>
            {landing.model && s.page === 1 && <ModelInfo make={landing.model.make} model={landing.model.model} />}
            {speed && (
              <section className="model-info sell-speed">
                <h2>{t("Cik ātri pārdodas")}</h2>
                <p>{t("Puse ss.com sludinājumu par {name} tiek noņemti {d} dienu laikā; {c}% no tiem cena tikusi samazināta.", { name: `${landing.model?.make} ${trTitle(landing.model?.model ?? "", t)}`, d: speed.medianDays, c: speed.cutPct })}</p>
                <p className="fine">{t("Pēc {n} sludinājumiem, kas parādījušies kopš 12.11.2026. Noņemts sludinājums ne vienmēr nozīmē pārdotu.", { n: formatNumber(speed.n) })}</p>
              </section>
            )}
            {landing.area && areaStats && areaStats.asking.sqm && (
              <section className="model-info">
                <h2>{t("Cik maksā dzīvoklis apkaimē {name}?", { name: landing.area.name })}</h2>
                <p>
                  {t("Piedāvājuma cenu mediāna ir {p} €/m² ({n} aktīvi sludinājumi), tipiskā dzīvokļa cena {m}.", { p: formatNumber(areaStats.asking.sqm), n: formatNumber(areaStats.asking.n), m: formatPrice(areaStats.asking.median ?? 0) })}
                  {areaStats.vzd ? ` ${t("Reālajos VZD darījumos pēdējos 12 mēnešos apkaimes centra apkārtnē mediāna ir {p} €/m² ({n} darījumi), tipiskā cena {m}.", { p: formatNumber(areaStats.vzd.sqm), n: formatNumber(areaStats.vzd.n), m: formatPrice(areaStats.vzd.median) })}` : ""}
                </p>
                {areaStats.byRooms.length > 0 && (
                  <div className="table-scroll">
                    <table className="pm-table">
                      <thead><tr><th>{t("Istabas")}</th><th>€/m²</th><th>{t("Tipiskā cena")}</th><th>{t("Sludinājumi")}</th></tr></thead>
                      <tbody>
                        {areaStats.byRooms.map((r) => (
                          <tr key={r.rooms}><td>{r.rooms >= 4 ? "4+" : r.rooms}</td><td>{formatNumber(r.sqm)}</td><td>{formatPrice(r.median)}</td><td>{formatNumber(r.n)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="fine">{t("Piedāvājuma cenas ir sludinājumu cenas, nevis darījumu cenas.")} <a href={lp("/dati")}>{t("Kā skaitām")}</a></p>
              </section>
            )}
            {landing.area && s.page === 1 && areaInfo(landing.area.city, landing.area.name, locale) && (
              <section className="model-info">
                <h2>{t("Par apkaimi: {name}", { name: landing.area.name })}</h2>
                <p>{areaInfo(landing.area.city, landing.area.name, locale)}</p>
              </section>
            )}
            {overview && (
              <MarketOverview
                mo={overview}
                title={landing.h1}
                rent={s.deal === "rent"}
                roomHref={landing.more && !landing.more.current && /\/dzivokli(-ire)?(\/|$)/.test(landing.path)
                  ? (r) => (/^\d+$/.test(r) ? lp(`${landing.more!.base}/${roomsSlug(Number(r))}`) : undefined)
                  : undefined}
              />
            )}
            {landing.dealSwitch && <p><a href={lp(landing.dealSwitch.href)}>{landing.dealSwitch.label} →</a></p>}
            {landing.facet === "ptype" && (
              <ul className="seo-links">
                {PROPERTY_TYPES.map((pt: PropertyType) => <li key={pt}><a href={lp(propertyHref(pt, "sell"))}>{t(PROPERTY_PLURAL[pt])}</a></li>)}
              </ul>
            )}
            {landing.more && <SeoMoreLinks more={landing.more} />}
            {facets.length > 0 && (
              <ul className="seo-links">
                {facetBy === "region" && <li><a href={lp(`${landing!.path}/${RIGA_DISTRICT.slug}`)}>{regionName(RIGA_DISTRICT.name, locale)}</a></li>}
                {facets.slice(0, 80).map((f) => {
                  const href = facetHref(f);
                  const label = facetBy === "region" ? regionName(f.name, locale) : facetBy === "model" ? trTitle(f.name, t) : f.name;
                  return href ? <li key={f.id}><a href={lp(href)}>{label}</a> <span className="fine">{f.n}</span></li> : null;
                })}
              </ul>
            )}
          </div>
        )}
      </section>
      {/* Filtru panelis — atsevišķa kolonna: datorā atveroties tas ieņem vietu labajā malā
          un rezultātu kolonna sašaurinās; aizverot lapa atkal ir pilnā platumā. */}
      <aside className="filter-col">
        <FiltersBox active={Object.keys(flat).filter((k) => !["cat", "vc", "sort", "page"].includes(k)).length}>
          <SearchFilters initial={flat} regions={regions} sources={srcCounts} />
        </FiltersBox>
      </aside>
    </main>
  );
}

