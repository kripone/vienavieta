// Render background worker: visi fona darbi bez web servera (sk. src/lib/background.ts).
// Palaišana: `npm run worker` (Render: type worker, startCommand "npm run worker").
// Web servisam tad jāiestata BACKGROUND_JOBS=off, lai darbi neizpildās divreiz
// (vairākums jau tā sargāti ar crawl_state rindām / withCrawlLock, bet ievākšanas pārlūks tērētu atmiņu abos).
import "dotenv/config";
import { startBackgroundJobs } from "../src/lib/background";

process.on("unhandledRejection", (e) => console.error("[worker] unhandledRejection:", e));
process.on("uncaughtException", (e) => console.error("[worker] uncaughtException:", e));

startBackgroundJobs()
  .then(() => console.log("[worker] fona darbi palaisti"))
  .catch((e) => {
    console.error("[worker] starts neizdevās:", e);
    process.exit(1);
  });
