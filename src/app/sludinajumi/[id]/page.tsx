import { safeHref } from "@/lib/safe-url";
import { seriesAnchor } from "@/content/series";
import { listingSummary } from "@/lib/listing-summary";
import { AreaFacts } from "@/components/area-facts";
import { sellerFactLabel } from "@/lib/seller-facts";
import { ModelInfo } from "@/components/model-info";
import { areaInfo } from "@/content/areas";
import { trTitle } from "@/i18n/content";
import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactReveal } from "@/components/contact-reveal";
import { FinanceCalc } from "@/components/finance-calc";
import { partnerUrl } from "@/lib/constants";
import { FavBanner } from "@/components/fav-banner";
import { FavButton } from "@/components/fav-button";
import { ReportButton } from "@/components/report-button";
import { Gallery } from "@/components/gallery";
import { ExtThumb } from "@/components/ext-thumb";
import { priceUnit } from "@/components/listing-card";
import { OwnerActions } from "@/components/owner-actions";
import { evRange, EV_REAL, roundKm } from "@/content/ev-range";
import { COUNTRY_NAMES, DEAL_LABEL, FINANCE, PROPERTY_PLURAL, SOURCE_LABEL, VEHICLE_CLASS_LABEL, type VehicleClass } from "@/lib/constants";
import { formatNumber, formatPrice, timeAgo } from "@/lib/format";
import { listingIll } from "@/lib/illustrations";
import { ssBigThumb } from "@/lib/ext-img";
import { landLabel } from "@/lib/listing-input";
import { CompareToggle } from "@/components/compare";
import { EvalBadge } from "@/components/eval-badge";
import { alsoAt } from "@/lib/dedupe";
import { listingHistory } from "@/lib/history";
import { sellSpeed } from "@/lib/sell-speed";
import { ListingMapLazy } from "@/components/listing-map-lazy";
import { JsonLd } from "@/components/json-ld";
import { appBase, langAlternates, propertyHref, regionName, vehicleHref, type Crumb } from "@/lib/seo";
import type { PropertyType } from "@/lib/constants";
import { PriceHistory } from "@/components/price-history";
import { dealsForListing } from "@/lib/vzd";
import { VzdDeals } from "@/components/vzd-deals";
import { priceEvals } from "@/lib/price-eval";
import { favoriteIds } from "@/lib/favorites";
import { fullLocation, getListing, locationLabel, similarListings } from "@/lib/listings";
import { ListingCard } from "@/components/listing-card";
import { getCurrentUser, isModerator } from "@/lib/session";
import { soft } from "@/lib/errors";
import { Tip } from "@/components/tip";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ saglabats?: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id } = await props.params;
  const d = await getListing(id).catch(() => null); // nederīgs id (roboti, vecas saites) ir gaidīts – nežurnālējam
  if (!d || d.l.status === "deleted") return { title: (await getT()).t("Sludinājums nav atrasts") };
  const external = d.l.source !== "own";
  return {
    title: trTitle(d.l.title, (await getT()).t),
    description: `${formatPrice(d.l.price)} · ${fullLocation(d.l.address, d.place, d.region, d.regionKind)}`,
    alternates: external ? { canonical: `/sludinajumi/${d.l.id}` } : langAlternates(`/sludinajumi/${d.l.id}`, (await getT()).locale),
    // citu portālu sludinājumi ir tikai fakti + saite: meklētājos tos nerādām (indeksējam SEO lapas un pašu sludinājumus)
    robots: external || d.l.status !== "active" ? { index: false, follow: true } : undefined,
    openGraph: { images: d.photos[0] ? [d.photos[0].url] : d.l.externalThumbUrl ? [d.l.externalThumbUrl] : ["/og.png"] },
  };
}

export default async function ListingPage(props: Props) {
  const { t, tp, lp, locale } = await getT();
  const { id } = await props.params;
  const { saglabats } = await props.searchParams;
  const [d, user] = await Promise.all([getListing(id), getCurrentUser()]);
  if (!d) notFound();
  const l = d.l;
  const isOwner = Boolean(user && l.userId === user.id);
  const isMod = isModerator(user);
  if (l.status === "deleted" || ((l.status === "hidden" || l.status === "pending") && !isOwner && !isMod)) notFound();

  const ev = l.kind === "vehicle" && l.fuel === "Elektro" ? evRange(d.make, d.model, l) : null;
  const kmSpan = (e: NonNullable<typeof ev>, f: number) => (e.upTo || e.min === e.max ? `${roundKm(e.max * f)}` : `${roundKm(e.min * f)}–${roundKm(e.max * f)}`);
  const fmtL = (v: string) => new Intl.NumberFormat(locale === "en" ? "en-GB" : locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(v));
  const rows: [string, string | number | React.ReactElement | null | undefined][] =
    l.kind === "vehicle"
      ? [
          ["Transporta veids", l.vehicleClass ? VEHICLE_CLASS_LABEL[l.vehicleClass as VehicleClass] : null],
          ["Marka", d.make ?? l.makeText],
          ["Modelis", d.model ?? l.modelText],
          ["Komplektācija", l.trim],
          ["Gads", l.year],
          ["Nobraukums", l.mileageKm != null ? `${formatNumber(l.mileageKm)} km` : null],
          ["Degviela", l.fuel],
          ["Ātrumkārba", l.gearbox],
          ["Virsbūve / tips", l.body],
          ["Tilpums", l.engineL ? `${Number(l.engineL).toFixed(1)} L` : null],
          ["Jauda", l.powerKw ? `${l.powerKw} kW (${Math.round(l.powerKw * 1.36)} ZS)` : null],
          ["Akumulators", l.batteryKwh ? `${l.batteryKwh} kWh` : null],
          ["Nobraukums ar uzlādi (WLTP)", ev ? (ev.upTo ? t("līdz {v} km", { v: ev.max }) : ev.min === ev.max ? `${ev.max} km` : `${ev.min}–${ev.max} km · ${t("atkarībā no versijas")}`) + (ev.variant ? ` (${ev.variant})` : "") : null],
          ["Reāli (aplēse)", ev ? <>{t("vasarā ~{s} km, ziemā ~{w} km", { s: kmSpan(ev, EV_REAL.SUMMER), w: kmSpan(ev, EV_REAL.WINTER) })} <a href={lp("/dati#ev")} className="muted">{t("Kā rēķinām?")}</a></> : null],
          ["Piedziņa", l.drive],
          ["Krāsa", l.color],
          ["Vietu skaits", l.seats],
          ["Bojājumi", l.defects ? l.defects.split(", ").map((x) => t(x)).join(", ") : null],
          ["Tehniskā apskate", l.inspectionUntil ? t("līdz {d}", { d: l.inspectionUntil }) : null],
          ["Durvju skaits", l.doors],
          ["Stūre", l.steering === "right" ? t("Labajā pusē") : l.steering === "left" ? t("Kreisajā pusē") : null],
          ["Pirmā reģistrācija", l.firstRegistration],
          ["Pirmās reģistrācijas valsts", l.firstRegCountry && COUNTRY_NAMES[l.firstRegCountry] ? t(COUNTRY_NAMES[l.firstRegCountry]) : null],
          ["Euro standarts", l.euroStandard],
          ["CO₂ izmeši", l.co2 ? `${l.co2} g/km` : null],
          ["Pašmasa", l.curbWeightKg ? `${formatNumber(l.curbWeightKg)} kg` : null],
          ["Riteņu izmērs", l.wheelSize],
          ["Patēriņš vidēji (ražotāja dati)", l.fuelCombined ? `${fmtL(l.fuelCombined)} l/100 km` : null],
          ["Patēriņš pilsētā", l.fuelCity ? `${fmtL(l.fuelCity)} l/100 km` : null],
          ["Patēriņš ārpus pilsētas", l.fuelHighway ? `${fmtL(l.fuelHighway)} l/100 km` : null],
        ]
      : [
          ["Īpašuma veids", l.propertyType],
          ["Darījums", l.deal ? DEAL_LABEL[l.deal] : null],
          ["Platība", l.areaM2 ? `${Number(l.areaM2)} m²` : null],
          ["Cena par m²", l.areaM2 && l.deal === "sell" ? `${formatNumber(Math.round(l.price / Number(l.areaM2)))} €` : null],
          ["Istabas", l.rooms],
          ["Stāvs", l.floor != null ? `${l.floor}${l.floors ? " / " + l.floors : ""}` : l.floors ? t("{n} stāvi", { n: l.floors }) : null],
          ["Zeme", l.landM2 ? landLabel(l.landM2) : null],
          ["Sērija", l.series ? <a href={lp(`/serijas#${seriesAnchor(l.series)}`)}>{t(l.series)}</a> : null],
          ["Mājas tips", l.material],
          ["Apkure", l.heating],
          ["Stāvoklis", l.condition],
          ["Būvēts", l.builtYear],
          ["Lietošanas mērķis", l.purpose],
          // VZD kadastra atvērtie dati (src/lib/importers/cadastre.ts): mājai/zemei īpašuma numurs, dzīvoklim – mājas apzīmējums
          ["Kadastra numurs", l.cadNr ? <a href={lp(`/novertejums?veids=kadastrs&kad=${l.cadNr}`)} title={t("Novērtēt pēc kadastra numura")}>{l.cadNr}</a> : null],
          ["Ēkas kadastra apzīmējums", l.cadBuilding && !l.cadNr ? l.cadBuilding : null],
          ["Ērtības", l.amenities.length ? l.amenities.map((a) => t(a)).join(", ") : null],
        ];
  const evaluation = (await priceEvals([l.id]).catch(soft("sludinajumi/[id]", new Map()))).get(l.id);
  const elsewhere = (await alsoAt([{ id: l.id, groupKey: l.groupKey }]).catch(soft("sludinajumi/[id]", new Map()))).get(l.id) ?? [];
  const history = await listingHistory({ id: l.id, price: l.price, createdAt: l.createdAt }).catch(soft("sludinajumi/[id]", null));
  const speed = l.kind === "vehicle" && l.makeId && l.modelId ? await sellSpeed(l.makeId, l.modelId).catch(soft("sludinajumi/[id]", null)) : null;
  const vzd = l.kind === "property" && l.propertyType === "Dzīvoklis" && l.deal === "sell" ? await dealsForListing(l).catch(soft("sludinajumi/[id]", null)) : null;
  const isFav = user && !isOwner ? (await favoriteIds(user.id, [l.id])).has(l.id) : false;
  const similar = l.status === "active" ? await similarListings(l).catch(soft("sludinajumi/[id]", [])) : [];
  const simEvals = similar.length ? await priceEvals(similar.map((x) => x.id)).catch(soft("sludinajumi/[id]", new Map())) : new Map();
  // fakti no pārdevēja apraksta (mūsu teikumi; „nav bijis avārijās” nerādām, ja portāls atzīmējis bojājumus)
  const sellerFacts = (l.sellerFacts ?? []).filter((k) => !(k === "no_accidents" && l.defects)).map(sellerFactLabel).filter((x): x is string => Boolean(x));
  const summary = listingSummary(l, { make: d.make ?? null, model: d.model ?? null, place: d.place ?? null }, evaluation, vzd, t, tp);
  const seller = (d.sellerType === "dealer" || d.sellerType === "agency") && d.companyName ? d.companyName : d.sellerName || t("Privātpersona");
  const unit = priceUnit(l.deal, t);
  const ext = l.source !== "own" ? safeHref(l.externalUrl) ?? null : null;
  const src = SOURCE_LABEL[l.source] ?? l.source;

  // ceļš uz SEO lapām (iekšējās saites)
  const crumbs: Crumb[] = [];
  if (l.kind === "vehicle" && l.vehicleClass) {
    const root = vehicleHref(l.vehicleClass as VehicleClass);
    if (root) {
      crumbs.push({ name: l.vehicleClass === "car" ? "Auto" : "Moto", href: root });
      if (d.make) crumbs.push({ name: d.make, href: vehicleHref(l.vehicleClass as VehicleClass, d.make)! });
      if (d.make && d.model) crumbs.push({ name: trTitle(d.model, t), href: vehicleHref(l.vehicleClass as VehicleClass, d.make, d.model)! });
    }
  } else if (l.kind === "property") {
    crumbs.push({ name: "Īpašumi", href: "/ipasumi" });
    if (l.propertyType) {
      const pt = l.propertyType as PropertyType;
      const deal = l.deal === "rent" ? "rent" : "sell";
      crumbs.push({ name: t(PROPERTY_PLURAL[pt]), href: propertyHref(pt, deal) });
      if (d.region && d.regionCountry !== "LT") crumbs.push({ name: regionName(d.region, locale), href: propertyHref(pt, deal, d.region) });
    }
  }
  const ld = l.source === "own" && l.status === "active"
    ? {
        "@context": "https://schema.org",
        "@type": l.kind === "vehicle" && l.vehicleClass === "car" ? "Car" : "Product",
        name: l.title,
        url: `${appBase()}${lp(`/sludinajumi/${l.id}`)}`,
        ...(d.photos.length ? { image: d.photos.slice(0, 5).map((p: { url: string }) => (p.url.startsWith("http") ? p.url : `${appBase()}${p.url}`)) } : {}),
        ...(l.description ? { description: l.description.slice(0, 500) } : {}),
        ...(d.make ? { brand: { "@type": "Brand", name: d.make } } : {}),
        ...(d.model ? { model: d.model } : {}),
        ...(l.kind === "vehicle" && l.year ? { vehicleModelDate: String(l.year) } : {}),
        ...(l.kind === "vehicle" && l.mileageKm != null ? { mileageFromOdometer: { "@type": "QuantitativeValue", value: l.mileageKm, unitCode: "KMT" } } : {}),
        offers: { "@type": "Offer", price: l.price, priceCurrency: "EUR", availability: "https://schema.org/InStock", url: `${appBase()}/sludinajumi/${l.id}`, itemCondition: "https://schema.org/UsedCondition" },
      }
    : null;

  const calcEl = l.status !== "active" ? null
    : l.kind === "vehicle" && !l.deal?.match(/^(rent|day|buy)$/) && l.price >= FINANCE.lease.minPrice ? <FinanceCalc price={l.price} kind="lease" applyUrl={partnerUrl(process.env.LEASING_PARTNER_URL, { price: l.price })} />
    : l.kind === "property" && l.deal === "sell" && l.price >= FINANCE.mortgage.minPrice ? <FinanceCalc price={l.price} kind="mortgage" applyUrl={partnerUrl(process.env.MORTGAGE_PARTNER_URL, { price: l.price })} />
    : null;
  // Bezmaksas VIN pārbaude pie auto sludinājuma: tikai reģistrētiem lietotājiem; VIN var ievadīt pats, jo sludinājumos tā gandrīz nekad nav (carVertical poga pagaidām noņemta — līgums vēl nav parakstīts)
  // tirgusdati.lv: sludinājuma vēsture arī pirms 2026. gada novembra (ss.com / city24.lv);
  // saite jau satur oriģinālo sludinājuma adresi (?q=), tāpēc cilvēkam nekas nav jākopē
  const tirgusDatiUrl = ext && (l.source === "ss.com" || l.source === "city24.lv") && l.status === "active"
    ? `https://tirgusdati.lv/vesture?q=${encodeURIComponent(ext)}`
    : null;
  // kadastrakarte.lv (lietotājs 2026-12-18): karte atveras uz sludinājuma vietas ar zemes vienību robežām
  // (`/ipasumu-karte?ll=<lat>,<lon>&z=<tālummaiņa>`); bez precīzas adreses – apkārtne, tālāka tālummaiņa
  const exactGeo = l.geoPrecision === "street";
  // dzīvokļiem saite ir tikai īpašuma atskaitē (lietotājs 2026-12-18), sludinājumā – zemei, mājām u.c.
  const kadastraKarteUrl = l.kind === "property" && l.propertyType !== "Dzīvoklis" && l.propertyType !== "Istaba" && l.lat != null && l.lon != null
    ? `https://kadastrakarte.lv/ipasumu-karte?ll=${l.lat.toFixed(5)}%2C${l.lon.toFixed(5)}&z=${exactGeo ? 18 : 15}`
    : null;
  // pārbaudes un vēstures kartītes: datorā labajā kolonnā, telefonā saturā
  // (tāpat kā kalkulators un favorītu baneris — viena definīcija, divas vietas)
  const historyBox = (id: string) => history ? <PriceHistory h={history} external={l.source !== "own"} speed={speed} id={id} /> : null;
  const tirgusDatiBox = (cls: string) => tirgusDatiUrl ? (
    <section className={cls}>
      <h2>{t("Vai šis sludinājums jau bijis tirgū?")}</h2>
      <p>{t("Pirmā cena, cenu maiņas un dienas tirgū arī pirms 2026. gada novembra — tirgusdati.lv. Dati var būt nepilnīgi.")}</p>
      <a className="btn" href={tirgusDatiUrl} rel="nofollow">{t("Pārbaudīt vēsturi tirgusdati.lv")} ↗</a>
      <p className="fine">{t("Atvērsies tajā pašā logā; atpakaļ tiksi ar pārlūka bultiņu. Saite jau ir ielikta, nekas nav jākopē.")}</p>
    </section>
  ) : null;
  const atskaiteBox = (cls: string) => l.kind === "property" && l.status === "active" ? (
    <section className={cls}>
      <h2>{t("Īpašuma atskaite")}</h2>
      <p>{t("Viss par šo īpašumu vienā lapā: cenu vēsture, reālās darījumu cenas, ēka un kas ir tuvumā, transports, plūdu risks, troksnis un īres atdeve.")}</p>
      <a className="btn" href={lp(`/sludinajumi/${l.id}/atskaite`)}>{t("Atvērt atskaiti")}</a>
    </section>
  ) : null;
  const kadastraBox = (cls: string) => kadastraKarteUrl ? (
    <section className={cls}>
      <h2>{t("Zemes robežas un apkārtne kadastra kartē")}</h2>
      <p>{t("Zemes vienību robežas, kadastra dati, apgrūtinājumi, plūdu un trokšņa zonas, teritorijas plānojums — kadastrakarte.lv.")}</p>
      <a className="btn" href={kadastraKarteUrl} rel="nofollow">{t("Skatīt kadastra kartē")} ↗</a>
      <p className="fine">{exactGeo ? t("Karte atvērsies tieši pie šīs adreses.") : t("Precīza adrese nav zināma — karte atvērsies apkārtnē.")}</p>
    </section>
  ) : null;
  const alsoBox = (cls: string) => elsewhere.length > 0 ? (
    <div className={cls}>
      <b>{t("Šis pats sludinājums arī:")}</b>
      <ul>
        {elsewhere.map((a: { id: string; source: string; url: string; price: number }) => (
          <li key={a.id}>
            {a.source === "own" ? (
              <a href={lp(a.url)}>VienāVietā</a>
            ) : (
              <a href={safeHref(a.url)} rel="nofollow noopener noreferrer">{SOURCE_LABEL[a.source] ?? a.source} ↗</a>
            )}{" "}
            <span className="fine">{formatPrice(a.price)}</span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;
  return (
    <main className="wrap">
      {crumbs.length > 0 && (
        <nav className="crumbs" aria-label={t("Ceļš")}>
          <a href={lp("/")}>VienāVietā</a>
          {crumbs.map((c) => <span key={c.href}> › <a href={lp(c.href)}>{t(c.name)}</a></span>)}
        </nav>
      )}
      {crumbs.length > 0 && l.source === "own" && (
        <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ name: "VienāVietā", href: "/" }, ...crumbs].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${appBase()}${lp(c.href)}` })) }} />
      )}
      {ld && <JsonLd data={ld} />}
      {saglabats && isOwner && <p className="welcome">{l.status === "active" ? t("Sludinājums saglabāts un redzams visiem.") : t("Sludinājums saglabāts.")}</p>}
      {l.status === "sold" && <p className="alert">{t("Šis sludinājums ir atzīmēts kā pārdots.")}</p>}
      {l.status === "hidden" && (isOwner || isMod) && <p className="alert">{t("Sludinājumu paslēpis moderators, un citi to neredz.")}</p>}
      {l.status === "pending" && isMod && !isOwner && <p className="alert">{t("Paslēpts pēc lietotāju sūdzībām. Izlem sadaļā")} <a href="/moderacija">{t("Moderācija")}</a>.</p>}
      {l.status === "pending" && isOwner && <p className="alert">{t("Sludinājums ir paslēpts pēc vairāku lietotāju sūdzībām. Moderators to pārbaudīs, un pēc tam tas atkal būs redzams.")}</p>}
      {isOwner && <OwnerActions id={l.id} status={l.status} />}
      <div className="det">
        <div className="det-media">
        {!d.photos.length && l.source !== "own" && l.externalThumbUrl && process.env.EXTERNAL_THUMBS !== "off" ? (
          // ārējam sludinājumam: bilde no avota servera; ss.com gadījumā lielais 800px variants,
          // rezervē 174px sīktēls, tad ilustrācija (ja avots bloķē karstās saites)
          <div className="ext-hero">
            <ExtThumb src={ssBigThumb(l.externalThumbUrl) ?? l.externalThumbUrl} fallbackSrc={l.externalThumbUrl} source={SOURCE_LABEL[l.source] ?? l.source} ill={{ kind: l.kind, vehicleClass: l.vehicleClass, body: l.body, color: l.color, propertyType: l.propertyType }} alt={trTitle(l.title, t)} />
          </div>
        ) : (
          <Gallery photos={d.photos} title={l.title} placeholder={listingIll(l)} source={l.source !== "own" ? SOURCE_LABEL[l.source] ?? l.source : undefined} fallback={l.source !== "own" ? l.externalThumbUrl : null} />
        )}
          {!isOwner && <div className="det-fav"><FavButton id={l.id} on={isFav} loggedIn={Boolean(user)} /></div>}
        </div>
        <div className="det-side">
          <div className="det-title">
            <h1>{trTitle(l.title, t)}</h1>
            <div className="card-tools">
              <CompareToggle id={l.id} kind={l.kind} />
            </div>
          </div>
          <div className="det-price">
            {formatPrice(l.price)} {unit && <small>{unit}</small>}
          </div>
          <p className="meta">
            {(d.place || l.address) && <span>📍 {fullLocation(l.address, d.place, d.region, d.regionKind)}</span>}
            <span>{ext ? t("Pievienots {when}", { when: timeAgo(l.createdAt, t) }) : t("Ievietots {when}", { when: timeAgo(l.createdAt, t) })}</span>
          </p>
          {evaluation && <EvalBadge e={evaluation} long />}
          {!ext && (
            <div className="panel seller" id="kontakti">
              <b>{seller}</b>
              <span className="fine">
                {t(d.sellerType === "agency" ? "Aģentūra" : d.sellerType === "dealer" ? (l.kind === "vehicle" ? "Auto salons" : "Aģentūra") : "Privātpersona")}
                {d.sellerVerified ? ` · ✔ ${t("identitāte apstiprināta")}` : ""}
              </span>
              {l.status === "active" && !isOwner && <ContactReveal id={l.id} />}
              {l.feedId && l.externalUrl && /^https?:\/\//.test(l.externalUrl) && (
                <a className="fine" href={safeHref(l.externalUrl)} rel="nofollow noopener noreferrer">{/(^|\.)city24\.lv$/.test(new URL(l.externalUrl).hostname) ? t("Sludinājums city24.lv") : t("Sludinājums salona mājaslapā")} ↗</a>
              )}
            </div>
          )}
          <section className="det-params">
            <h2>{t("Parametri")}</h2>
            <dl className="params">
              {rows.filter(([, v]) => v != null && v !== "").map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{typeof v === "string" ? t(v) : v}</dd>
                </div>
              ))}
            </dl>
          </section>
          {/* datorā labajā kolonnā; telefonā zemāk (pēc vēstures), lai neaizsedz kopsavilkumu un karti */}
          {calcEl && <div className="calc-side">{calcEl}</div>}
          <div className="calc-side fav-slot"><FavBanner kind="v" loggedIn={Boolean(user)} /></div>
          {/* datorā pārbaudes un vēsture aizpilda labo kolonnu zem kalkulatora,
              lai sānjoslā nepaliek tukša vieta; telefonā šīs pašas kartītes ir saturā */}
          {(history || tirgusDatiUrl || elsewhere.length > 0 || (l.kind === "property" && l.status === "active") || kadastraKarteUrl) && (
            <div className="side-only">
              {historyBox("vesture-side")}
              {tirgusDatiBox("partner-box")}
              {atskaiteBox("partner-box")}
              {kadastraBox("partner-box")}
              {alsoBox("panel also-panel")}
            </div>
          )}
        </div>
      <div className="det-body">
        {summary.length > 0 && (
          <section>
            <h2>{t("Īsumā")}</h2>
            <p className="desc">{summary.join(" ")}</p>
          </section>
        )}
        {sellerFacts.length > 0 && (
          <section>
            <h2>{t("Pārdevējs norāda")}</h2>
            <ul className="seller-facts">{sellerFacts.map((f) => <li key={f}>{t(f)}</li>)}</ul>
            {l.source !== "own" && <p className="fine">{t("Fakti no pārdevēja apraksta {src}; aprakstu skatiet oriģinālajā sludinājumā.", { src: SOURCE_LABEL[l.source] ?? l.source })}</p>}
          </section>
        )}
        {l.features.length > 0 && (
          <details className="feat-box">
            <summary>{t("Aprīkojums")} ({l.features.length})</summary>
            <div className="features">
              {Object.entries(
                l.features.reduce<Record<string, string[]>>((acc, f) => {
                  const [g, item] = f.includes("|") ? f.split("|") : ["Aprīkojums", f];
                  (acc[g] ??= []).push(item);
                  return acc;
                }, {}),
              ).map(([g, items]) => (
                <div key={g}>
                  <h3>{t(g)}</h3>
                  <ul>{items.map((i) => <li key={i}>{t(i)}</li>)}</ul>
                </div>
              ))}
            </div>
            {l.source !== "own" && <p className="fine">{t("Aprīkojums pēc pārdevēja norādītā {src}.", { src: SOURCE_LABEL[l.source] ?? l.source })}</p>}
          </details>
        )}
        {l.kind === "vehicle" && l.vehicleClass === "car" && d.make && d.model && <ModelInfo make={d.make} model={d.model} year={l.year} trim={l.trim} fuel={l.fuel} gearbox={l.gearbox} />}
        {l.kind === "property" && areaInfo(d.region, d.place, locale) && (
          <section className="model-info">
            <h2>{t("Par apkaimi: {name}", { name: d.place! })}</h2>
            <p>{areaInfo(d.region, d.place, locale)}</p>
          </section>
        )}
        {l.kind === "property" && <AreaFacts l={l} region={d.region ?? null} place={d.place ?? null} />}
        {l.description && (
          <section>
            <h2>{t("Apraksts")}</h2>
            <p className="desc">{l.description}</p>
          </section>
        )}
        {l.kind === "property" && l.lat != null && l.lon != null && <ListingMapLazy lat={l.lat} lon={l.lon} exact={l.geoPrecision === "street"} />}
        {vzd && <VzdDeals data={vzd} perM2={l.areaM2 ? Math.round(l.price / Number(l.areaM2)) : null} />}
        {history && <div className="body-only">{historyBox("vesture")}</div>}
        {atskaiteBox("partner-box body-only")}
        {kadastraBox("partner-box body-only")}
        {tirgusDatiBox("partner-box body-only")}
        {l.kind === "vehicle" && (l.vehicleClass === "car" || l.vehicleClass === "moto") && l.status === "active" && (
          <section className="partner-box">
            <h2>{t("Bezmaksas VIN pārbaude")}</h2>
            <p>{t("Atver rūpnīcas komplektāciju un izsoļu arhīvus pēc VIN koda.")}{l.vin ? ` VIN: ${l.vin}` : ""}</p>
            {user ? (
              <form className="vin-form" action={lp("/vin-parbaude")} method="get">
                <label htmlFor="vin-in-listing">{t("VIN numurs")}</label>
                <div className="vin-row">
                  <input id="vin-in-listing" name="vin" defaultValue={l.vin ?? ""} maxLength={17} autoComplete="off" spellCheck={false} inputMode="text" placeholder="WVWZZZ1KZ8W123456" />
                </div>
                <button className="btn" type="submit">{t("Pārbaudīt VIN")} ↗</button>
              </form>
            ) : (
              <a className="btn" href={lp(`/ielogoties?next=${encodeURIComponent(lp(`/sludinajumi/${l.id}`))}`)} rel="nofollow">{t("Pieslēdzies, lai pārbaudītu VIN")} ↗</a>
            )}
          </section>
        )}
        {calcEl && <div className="calc-body">{calcEl}</div>}
        <div className="calc-body"><FavBanner kind="h" loggedIn={Boolean(user)} /></div>
        {ext && (
          <div className="panel seller ext-open">
            <b>{t("Sludinājums no {src}", { src })}</b>
            <p className="ext-note">
              {t("Šeit redzami tikai galvenie fakti. Bildes, aprakstu un pārdevēja kontaktus skaties oriģinālajā sludinājumā {src}.", { src })}
            </p>
            <a className="btn primary" href={ext} rel="nofollow noopener noreferrer">{t("Atvērt {src}", { src })} ↗</a>
          </div>
        )}
        {alsoBox("panel also-panel body-only")}
        {/* pamācība lejā, lai, parādoties pēc ielādes, nenobīda virsrakstu un cenu (CLS) */}
        {!isOwner && (
          <Tip id="listing-v1" steps={[
            { icon: "♡", title: "Saglabā favorītos", text: "Spied sirsniņu – sludinājums saglabāsies sadaļā „Favorīti”, un varēsi saņemt ziņu, ja cena kritīsies." },
            { icon: "📝", title: "Piezīme un statuss", text: "Favorītos katram sludinājumam vari pierakstīt piezīmi un atzīmēt statusu, piem. „Sazinājos” vai „Sarunāta apskate”. Ja piezīmē ieraksti dienu un laiku, piedāvāsim to ielikt kalendārā." },
            { icon: "👨‍👩‍👧", title: "Dalies ar ģimeni", text: "Favorītu sarakstu var nosūtīt ar saiti – citi var atzīmēt „patīk / nepatīk” un komentēt bez reģistrācijas." },
          ]} />
        )}
        {l.status === "active" && !isOwner && <ReportButton id={l.id} loggedIn={Boolean(user)} />}
      </div>
      </div>
      {/* telefonā apakšā vienmēr redzama josla: sirsniņa + galvenā darbība */}
      {l.status === "active" && !isOwner && (
        <div className="det-bar">
          <FavButton id={l.id} on={isFav} loggedIn={Boolean(user)} />
          {ext ? (
            <a className="btn primary" href={ext} rel="nofollow noopener noreferrer">
              <span>{t("Skatīt bildes un kontaktus")}</span>
              <small>{t("atvērsies {src}", { src })}</small>
            </a>
          ) : (
            <a className="btn primary" href="#kontakti"><span>{t("Sazināties ar pārdevēju")}</span></a>
          )}
        </div>
      )}
      {/* „Cik vērts ir tavs …?” – virs līdzīgajiem sludinājumiem (lietotājs 2026-11-27) */}
      {(() => {
        // „Cik vērts ir tavs …?” — aicinājums novērtēt savu auto/dzīvokli (iepildām šī sludinājuma marku/modeli vai vietu)
        const v = l.kind === "vehicle" && l.vehicleClass === "car"
          ? { h: t("Cik vērts ir tavs auto?"), p: t("Uzzini sava auto tirgus cenu pēc tūkstošiem līdzīgu sludinājumu."), href: `/novertejums?${new URLSearchParams({ ...(l.makeId ? { make: String(l.makeId) } : {}), ...(l.modelId ? { model: String(l.modelId) } : {}) })}` }
          : l.kind === "property" && l.propertyType === "Dzīvoklis"
            ? { h: t("Cik vērts ir tavs dzīvoklis?"), p: t("Uzzini cenu pēc līdzīgiem sludinājumiem un reālajiem darījumiem tavā mājā."), href: `/novertejums?${new URLSearchParams({ veids: "dzivoklis", ...(l.placeId ? { vieta: String(l.placeId) } : {}) })}` }
            : null;
        return v ? (
          <a className="value-cta wide" href={lp(v.href)}>
            <b>{v.h}</b>
            <span>{v.p}</span>
            <span className="btn">{t("Novērtēt bez maksas")} →</span>
          </a>
        ) : null;
      })()}
      {similar.length > 0 && (
        <section className="similar">
          <h2>{t("Līdzīgi sludinājumi")}</h2>
          <div className="list results-list grid">
            {similar.map((x) => <ListingCard key={x.id} l={x} evaluation={simEvals.get(x.id)} heading="h3" />)}
          </div>
        </section>
      )}
    </main>
  );
}
