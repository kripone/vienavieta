"use client";
import { useT } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

type Social = { google: boolean; facebook: boolean; apple: boolean; telegram: boolean };
const SOCIAL_LABEL = { google: "Google", facebook: "Facebook", apple: "Apple" } as const;

/** Google “G” logo, lai poga izskatās kā īsta Google poga, nevis tukša balta poga. */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </svg>
  );
}

/** Oficiālais Telegram Login Widget (poga nāk no telegram.org skripta). */
function TelegramLogin({ bot, next, lang }: { bot: string; next: string; lang: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.async = true;
    s.setAttribute("data-telegram-login", bot);
    s.setAttribute("data-size", "large");
    s.setAttribute("data-lang", lang); // pogas teksts lapas valodā
    s.setAttribute("data-radius", "8");
    s.setAttribute("data-userpic", "false");
    s.setAttribute("data-request-access", "write");
    s.setAttribute("data-auth-url", `${window.location.origin}/api/auth/telegram?next=${encodeURIComponent(next)}`);
    ref.current.innerHTML = "";
    ref.current.appendChild(s);
  }, [bot, next, lang]);
  return <div ref={ref} className="tg-login" />;
}

export function LoginForm({ next, social, telegramBot }: { next: string; social: Social; telegramBot?: string }) {
  const { t, locale } = useT();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(value)) {
      setState("error");
      setMessage(t("Ievadi derīgu e-pasta adresi."));
      return;
    }
    setState("sending");
    const { error } = await authClient.signIn.magicLink({
      email: value,
      callbackURL: next,
      newUserCallbackURL: `/profils?jauns=1`,
      errorCallbackURL: "/ielogoties",
    });
    if (error) {
      setState("error");
      setMessage(error.status === 429 ? t("Pārāk daudz mēģinājumu. Pagaidi minūti un mēģini vēlreiz.") : t("Neizdevās nosūtīt saiti. Mēģini vēlreiz."));
      return;
    }
    setState("sent");
  }

  const providers = (Object.keys(SOCIAL_LABEL) as (keyof typeof SOCIAL_LABEL)[]).filter((p) => social[p]);

  if (state === "sent") {
    return (
      <div className="panel">
        <h2>{t("Pārbaudi e-pastu")}</h2>
        <p>
          {t("Nosūtījām pieteikšanās saiti uz")} <b>{email.trim()}</b>. {t("Atver to šajā pašā ierīcē. Saite ir derīga 15 minūtes.")}
        </p>
        <button type="button" className="btn" onClick={() => setState("idle")}>
          {t("Izmantot citu e-pastu")}
        </button>
      </div>
    );
  }

  return (
    <div className="panel">
      {(providers.length > 0 || (social.telegram && telegramBot)) && (
        <>
          <div className="sso">
            {providers.map((p) => (
              <button key={p} type="button" className="btn" onClick={() => authClient.signIn.social({ provider: p, callbackURL: next, errorCallbackURL: "/ielogoties" })}>
                {p === "google" && <GoogleLogo />}
                {t("Turpināt ar {p}", { p: SOCIAL_LABEL[p] })}
              </button>
            ))}
            {social.telegram && telegramBot && <TelegramLogin bot={telegramBot} next={next} lang={locale} />}
          </div>
          <div className="or">
            <span>{t("vai ar e-pastu")}</span>
          </div>
        </>
      )}
      <form onSubmit={onSubmit} noValidate className="stack">
        <label className="field">
          {t("E-pasts")}
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("vards@epasts.lv")} required />
        </label>
        <button type="submit" className="btn primary" disabled={state === "sending"}>
          {state === "sending" ? t("Sūta…") : t("Sūtīt pieteikšanās saiti")}
        </button>
        {state === "error" && <p className="alert">{message}</p>}
        <p className="fine">{t("Parole nav vajadzīga: nosūtīsim saiti, ar kuru vari pieteikties. Ja konta vēl nav, tas tiks izveidots.")}</p>
      </form>
    </div>
  );
}
