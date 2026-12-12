import { SEO_FACET_SAME, SEO_INDEX_MIN } from "@/lib/constants";
// Kopīgā SEO lapu loģika (/auto, /moto, /ipasumi): filtri no adreses + metadati.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { SearchView, type SP } from "@/components/search-view";
import { formatNumber, formatPrice } from "./format";
import { parseSearch, priceSummary } from "./search";
import { langAlternates, type Landing } from "./seo";
import type { Locale, T } from "@/i18n/core";

type Props = { params: Promise<{ slug?: string[] }>; searchParams: Promise<SP> };

const pageOf = (sp: SP) => {
  const n = Number(typeof sp.page === "string" ? sp.page : 1);
  return Number.isInteger(n) && n > 1 && n <= 1000 ? n : 1;
};

export function landingRoute(resolve: (parts: string[], tr: { t: T; locale: Locale }) => Promise<Landing | null>) {
  async function load(props: Props) {
    const { slug = [] } = await props.params;
    const parts = slug.map((p) => decodeURIComponent(p).toLowerCase());
    const { t, locale } = await getT();
    const landing = await resolve(parts, { t, locale }).catch(() => null);
    if (!landing) notFound();
    return landing;
  }

  async function generateMetadata(props: Props): Promise<Metadata> {
    const landing = await load(props);
    const sp = await props.searchParams;
    const page = pageOf(sp);
    const { t, tp, locale } = await getT();
    const sum = await priceSummary(parseSearch(landing.raw)).catch(() => null);
    // filtra lapa, kas gandrīz sakrīt ar vecāklapu (piem. modelis, kura visi sludinājumi ir dīzeļi): canonical uz vecāklapu
    const parent = landing.more?.current && landing.more.base !== landing.path ? landing.more : null;
    const parentSum = parent && sum && sum.n >= SEO_INDEX_MIN ? await priceSummary(parseSearch(parent.raw)).catch(() => null) : null;
    const sameAsParent = !!(parent && sum && parentSum && sum.n >= parentSum.n * SEO_FACET_SAME);
    const rent = landing.raw.deal === "rent";
    const money = (v: number) => (rent ? `${formatNumber(Math.round(v))} ${t("€/mēn.")}` : formatPrice(v));
    // platību amplitūda īpašumiem (meklē „noliktava 1000 m²”, „100 sqm warehouse”) – tikai fakti no sludinājumiem
    const areas = sum?.areaMin && sum.areaMax && sum.areaMax > sum.areaMin ? `, ${t("platība {a}–{b} m²", { a: formatNumber(Math.round(sum.areaMin)), b: formatNumber(Math.round(sum.areaMax)) })}` : "";
    const stats = sum && sum.n ? ` ${tp(sum.n, "sludinājums", "sludinājumi")}${sum.median ? `, ${t("cenas mediāna {p}", { p: money(sum.median) })}` : ""}${areas}.` : "";
    // virsrakstā skaits: tā mēs izceļamies pret ss.com u.c. meklēšanas rezultātos
    const count = sum && sum.n >= SEO_INDEX_MIN ? ` – ${tp(sum.n, "sludinājums", "sludinājumi")}` : "";
    // īpašumiem virsrakstā arī zemākā cena (Ventspils īre: ~25. pozīcija, 0 klikšķu; cena ir iemesls klikšķināt)
    const from = count && landing.raw.cat === "property" && (landing.raw.deal === "rent" || landing.raw.deal === "sell") && sum?.pMin ? `, ${t("no {p}", { p: money(sum.pMin) })}` : "";
    const areaTitle = landing.area && !rent && sum?.sqm ? t("Dzīvokļu cenas apkaimē {name} — {p} €/m²", { name: landing.area.name, p: formatNumber(sum.sqm) }) : null;
    const title = `${areaTitle ?? landing.title}${count}${from}${page > 1 ? ` – ${t("{n}. lapa", { n: page })}` : ""}`;
    const description = areaTitle
      ? `${t("Piedāvājuma cenu mediāna ir {p} €/m² ({n} aktīvi sludinājumi), tipiskā dzīvokļa cena {m}.", { p: formatNumber(sum!.sqm!), n: formatNumber(sum!.n), m: money(sum!.median ?? 0) })} ${t("Salīdzini cenas un cenu vēsturi.")}`
      : `${landing.about}${stats} ${t("Salīdzini cenas un cenu vēsturi.")}`;
    return {
      title,
      description,
      alternates: (() => {
        if (sameAsParent && page === 1) return langAlternates(parent!.base, locale);
        const a = langAlternates(landing.path, locale);
        return page > 1 ? { canonical: `${a.canonical}?page=${page}` } : a;
      })(),
      // tukšas un plānas lapas meklētājiem nerādām (sitemap arī tikai ar ≥ SEO_INDEX_MIN)
      robots: sum && sum.n < SEO_INDEX_MIN ? { index: false, follow: true } : undefined,
      openGraph: { title, description, url: langAlternates(landing.path, locale).canonical, images: [{ url: "/og.png", width: 1200, height: 630 }] },
    };
  }

  async function Page(props: Props) {
    const landing = await load(props);
    const sp = await props.searchParams;
    const raw: SP = { ...landing.raw };
    const page = pageOf(sp);
    if (page > 1) raw.page = String(page);
    if (typeof sp.sort === "string") raw.sort = sp.sort;
    return <SearchView raw={raw} landing={landing} />;
  }

  return { generateMetadata, Page };
}
