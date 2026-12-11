// „Pārbaudi savu VIN”: mūsu sludinājumu vēsture + Google meklēšana caur Gemini (src/lib/vin-check.ts).
// Testa posmā: noindex, nav izvēlnē un sitemap. Izslēdz ar VIN_CHECK=off.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { VinForm } from "./vin-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Pārbaudi auto pēc VIN"), robots: { index: false, follow: true } };
}

export default async function VinPage(props: { searchParams: Promise<{ vin?: string }> }) {
  if (process.env.VIN_CHECK === "off") notFound();
  const { t } = await getT();
  const sp = await props.searchParams;
  return (
    <main className="wrap mid vin-page">
      <h1>{t("Pārbaudi auto pēc VIN")}</h1>
      <p className="lead">{t("Meklējam šo VIN VienāVietā sludinājumu vēsturē un publiskajā internetā: izsoļu arhīvos (Copart, IAAI kopijas), vecos sludinājumos un nobraukuma ierakstos.")}</p>
      <VinForm initial={sp.vin ?? ""} />
      <section className="vin-about">
        <h2>{t("Ko pārbaudām")}</h2>
        <ul>
          <li>{t("agrākos sludinājumus un cenas VienāVietā")}</li>
          <li>{t("izsoles un bojājumu ierakstus, ko atrod Google")}</li>
          <li>{t("nobraukuma ierakstus un pretrunas starp avotiem")}</li>
        </ul>
        <p className="note">{t("Ja nekas nav atrasts, tas nav pierādījums, ka auto vēsture ir tīra. Pilnai vēsturei izmanto maksas atskaiti.")}</p>
      </section>
    </main>
  );
}
