// Render background worker: visi fona darbi bez web servera (sk. src/lib/background.ts).
// Palaišana: `npm run worker` (Render: type worker, startCommand "npm run worker").
// Web servisam tad jāiestata BACKGROUND_JOBS=off, lai darbi neizpildās divreiz
// (vairākums jau tā sargāti ar crawl_state rindām / withCrawlLock, bet ievākšanas pārlūks tērētu atmiņu abos).
import "dotenv/config";
import { execFile } from "node:child_process";
import { startBackgroundJobs } from "../src/lib/background";

process.on("unhandledRejection", (e) => console.error("[worker] unhandledRejection:", e));
process.on("uncaughtException", (e) => console.error("[worker] uncaughtException:", e));

startBackgroundJobs()
  .then(() => console.log("[worker] fona darbi palaisti"))
  .catch((e) => {
    console.error("[worker] starts neizdevās:", e);
    process.exit(1);
  });

// Mājas Mac worker (scripts/mac-worker/start.sh, WORKER_AUTO_UPDATE=1): ik 15 min salīdzina kodu ar GitHub;
// ja main ir jaunāks – iziet, launchd to pārstartē, un start.sh paņem jaunāko kodu (2026-12-19).
if (process.env.WORKER_AUTO_UPDATE === "1") {
  const run = (args: string[]) => new Promise<string>((res) => execFile("git", args, { timeout: 60_000 }, (e, out) => res(e ? "" : String(out).trim())));
  setInterval(async () => {
    const local = await run(["rev-parse", "HEAD"]);
    const remote = (await run(["ls-remote", "origin", "refs/heads/main"])).split(/\s+/)[0];
    if (local && remote && local !== remote) {
      console.log(`[worker] GitHub ir jaunāks kods (${remote.slice(0, 7)}) – pārstartējos`);
      process.exit(0);
    }
  }, 15 * 60_000).unref();
}
