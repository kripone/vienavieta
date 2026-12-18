import { getT } from "@/i18n/server";
import { moderationCounts } from "@/lib/moderation";
import { getCurrentUser, isModerator } from "@/lib/session";
import { IcoFlag, IcoHeart, IcoList, IcoShield, IcoUser } from "@/components/nav-icons";

/** Galvenes konta daļa: moderācija, favorīti, mani sludinājumi, profils (telefonā favorīti un mani sludinājumi ir ☰ izvēlnē). */
export async function UserMenu() {
  const { t } = await getT();
  const user = await getCurrentUser();
  if (!user) {
    return (
      <>
        <a href="/vin-parbaude" className="btn hide-sm" title={t("VIN pārbaude")}><IcoShield /><span className="nav-lbl">{t("VIN pārbaude")}</span></a>
        <a href="/ielogoties" className="btn">
          <IcoUser /><span className="hide-sm">{t("Ielogoties")}</span>
        </a>
      </>
    );
  }
  // Saloniem rāda uzņēmuma nosaukumu, privātpersonām vārdu
  const label =
    (user.sellerType === "dealer" || user.sellerType === "agency") && user.companyName ? user.companyName : (user.name || user.email).split(" ")[0];
  const mod = isModerator(user) ? await moderationCounts().catch(() => null) : null;
  return (
    <>
      {mod && (
        <a href="/moderacija" className="btn hide-sm" title={t("Moderācija")}>
          <IcoFlag /><span className="nav-lbl">{t("Moderācija")}</span>
          {mod.open > 0 && <span className="badge">{mod.open}</span>}
        </a>
      )}
      <a href="/favoriti" className="btn icon-btn hide-sm" title={t("Favorīti")} aria-label={t("Favorīti")}><IcoHeart /></a>
      <a href="/mani-sludinajumi" className="btn hide-sm" title={t("Mani sludinājumi")}><IcoList /><span className="nav-lbl">{t("Mani sludinājumi")}</span></a>
      <a href="/vin-parbaude" className="btn hide-sm" title={t("VIN pārbaude")}><IcoShield /><span className="nav-lbl">{t("VIN pārbaude")}</span></a>
      <a href="/profils" className="btn user-btn" title={t("Mans profils")}>
        <IcoUser /><span className="acct-name">{label}</span>
      </a>
    </>
  );
}
