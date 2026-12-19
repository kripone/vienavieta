/** Izpildās vienreiz, kad serveris startē. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { checkStorage } = await import("./lib/storage");
  await checkStorage();
  // fona darbi (src/lib/background.ts); ja tie darbojas atsevišķā worker servisā – BACKGROUND_JOBS=off
  if (process.env.BACKGROUND_JOBS !== "off") {
    const { startBackgroundJobs } = await import("./lib/background");
    await startBackgroundJobs();
  }
  // Pēc starta „sasildām” galvenās lapas, lai pirmais apmeklētājs vai meklētāja robots negaida uz tukšiem kešiem
  if (process.env.NODE_ENV === "production" && process.env.WARMUP !== "off") {
    const { WARMUP_PATHS } = await import("./lib/constants");
    const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
    // + apmeklētākās lapas pēdējās 7 dienās (visits_daily), lai populāras SEO lapas (piem. novadu mājas) neaprēķinās
    // apmeklētāja priekšā (2026-12-19: /ipasumi/majas/valmieras-novads LCP 5 s)
    const topPaths = async () => {
      try {
        const { db } = await import("./db");
        const { sql } = await import("drizzle-orm");
        const r = await db.execute<{ path: string }>(sql`
          select path from visits_daily
          where day >= current_date - 7 and path ~ '^/(en/|ru/|lt/)?(auto|moto|ipasumi|cenu-kritumi|cenu-karte|parskati|darijumi|serijas)(/|$)' and path !~ '[?#]'
          group by path order by sum(count) desc limit 25`);
        return r.rows.map((x) => x.path);
      } catch {
        return [];
      }
    };
    const warm = async () => {
      const paths = [...new Set([...WARMUP_PATHS, ...(await topPaths())])];
      for (const p of paths) {
        await fetch(base + p, { headers: { "user-agent": "VienaVieta-warmup" } }).then((r) => r.arrayBuffer()).catch(() => {});
      }
    };
    // pēc starta un tad ik 30 min (kešs pēc 6 h kļūst nederīgs; naktī bez apmeklētājiem rīta pirmais gaidītu sekundes)
    setTimeout(() => { void warm(); setInterval(() => void warm(), 30 * 60_000); }, 20_000);
  }
}

/** Servera kļūdas (lapas, server actions, API) → kļūdu žurnāls (src/lib/errors.ts). */
export async function onRequestError(err: unknown, request: { path: string; method: string; headers: Record<string, string | string[] | undefined> }, context: { routePath?: string; routeType?: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const e = err as Error & { digest?: string };
  // Next iekšējie signāli (pāradresācija, notFound, dinamiskā renderēšana) nav kļūdas
  if (typeof e?.digest === "string" && /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING)/.test(e.digest)) return;
  const { recordError } = await import("./lib/errors");
  const ua = request.headers["user-agent"];
  await recordError({
    source: "server",
    message: `${e?.message ?? String(err)}${context.routePath ? ` [${context.routeType ?? ""} ${context.routePath}]` : ""}`,
    stack: e?.stack,
    url: `${request.method} ${request.path}`,
    digest: e?.digest,
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  });
}
