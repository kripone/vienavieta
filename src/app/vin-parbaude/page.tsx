// „Pārbaudi savu VIN”: atsevišķa lapa (ne sludinājumos) — VIN ievade,
// marka pēc WMI (pirmie 3 simboli) un saites uz ārējiem dekoderiem ar jau ievadītu VIN,
// tāpat kā „Pārbaudīt vēsturi tirgusdati.lv”. Dati no dekoderiem netiek ielādēti paši.
// Testa posmā: noindex, nav izvēlnē un sitemap.
import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/session";
import { VinForm } from "./vin-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Pārbaudi auto pēc VIN"), robots: { index: false, follow: true } };
}

export default async function VinPage(props: { searchParams: Promise<{ vin?: string }> }) {
  const { t } = await getT();
  const sp = await props.searchParams;
  // VIN pārbaude tikai reģistrētiem lietotājiem: neielogotu sūta pieteikties, pēc tam atpakaļ šeit ar to pašu VIN
  await requireUser(`/vin-parbaude${sp.vin ? `?vin=${encodeURIComponent(sp.vin)}` : ""}`);
  return (
    <main className="wrap mid vin-page">
      <h1>{t("Pārbaudi auto pēc VIN")}</h1>
      <p className="lead">{t("Ievadi VIN un atver rūpnīcas komplektāciju pareizajā dekoderī: BMW — mdecoder, Mercedes — datacard, citām markām — vispārīgie avoti. Dekoderis atveras tajā pašā cilnē ar tavu VIN jau ievadītu — ar atpakaļ bultiņu atgriezīsies šeit.")}</p>
      <VinForm initial={sp.vin ?? ""} />
      <section className="vin-about">
        <h2>{t("Ko pārbaudām")}</h2>
        <ul>
          <li>{t("rūpnīcas komplektāciju un opciju kodus (ārējais dekoderis)")}</li>
          <li>{t("izsoles un bojājumu ierakstus (stat.vin)")}</li>
          <li>{t("tehniskos datus (NHTSA vPIC)")}</li>
        </ul>
        <p className="note">{t("Ja nekas nav atrasts, tas nav pierādījums, ka auto vēsture ir tīra. Pilnai vēsturei izmanto maksas atskaiti.")}</p>
      </section>
    </main>
  );
}
