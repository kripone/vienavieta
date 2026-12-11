import { getT } from "@/i18n/server";
import { moderationCounts } from "@/lib/moderation";
import { getCurrentUser, isModerator } from "@/lib/session";
import { AcctMenu } from "@/components/acct-menu";
import { LangSwitch } from "@/components/lang-switch";
import { ThemeToggle } from "@/components/theme-toggle";
import { IcoFlag, IcoHeart, IcoList, IcoUser } from "@/components/nav-icons";

/** Galvenes konta daļa: favorīti (ikona) + konta izvēlne (profils, mani sludinājumi, moderācija, valoda, tēma). */
export async function UserMenu() {
  const { t, lp } = await getT();
  const user = await getCurrentUser();
  const settings = (
    <div className="acct-settings">
      <LangSwitch />
      <ThemeToggle />
    </div>
  );
  if (!user) {
    return (
      <AcctMenu title={t("Ielogoties")} label={<><IcoUser /><span className="acct-name">{t("Ielogoties")}</span></>}>
        <a href="/ielogoties" className="acct-item"><IcoUser />{t("Ielogoties")}</a>
        <a href={lp("/favoriti")} className="acct-item"><IcoHeart />{t("Favorīti")}</a>
        {settings}
      </AcctMenu>
    );
  }
  // Saloniem rāda uzņēmuma nosaukumu, privātpersonām vārdu
  const label =
    (user.sellerType === "dealer" || user.sellerType === "agency") && user.companyName ? user.companyName : (user.name || user.email).split(" ")[0];
  const mod = isModerator(user) ? await moderationCounts().catch(() => null) : null;
  return (
    <>
      <a href="/favoriti" className="btn icon-btn hide-sm" title={t("Favorīti")} aria-label={t("Favorīti")}><IcoHeart /></a>
      <AcctMenu title={t("Mans profils")} label={<><IcoUser /><span className="acct-name">{label}</span>{mod && mod.open > 0 && <span className="badge">{mod.open}</span>}</>}>
        <a href="/profils" className="acct-item"><IcoUser />{t("Mans profils")}</a>
        <a href="/mani-sludinajumi" className="acct-item"><IcoList />{t("Mani sludinājumi")}</a>
        <a href="/favoriti" className="acct-item"><IcoHeart />{t("Favorīti")}</a>
        {mod && (
          <a href="/moderacija" className="acct-item"><IcoFlag />{t("Moderācija")}{mod.open > 0 && <span className="badge">{mod.open}</span>}</a>
        )}
        {settings}
      </AcctMenu>
    </>
  );
}
