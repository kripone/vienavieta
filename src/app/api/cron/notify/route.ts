import { timingSafeEqual } from "node:crypto";
import { runCronRound } from "@/lib/notify-scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Vienā procesā: neļaujam divām kārtām iet vienlaikus un biežāk kā reizi 5 minūtēs.
let running = false;
let lastRun = 0;

/**
 * Stundas kārta ar roku (parasti to palaiž servera fona cilpa, src/lib/notify-scheduler.ts).
 * Ja iestatīts CRON_SECRET, pieprasījumam jābūt ar galveni "Authorization: Bearer <CRON_SECRET>".
 * Bez tā izsaukums ir drošs: e-pasti netiek sūtīti biežāk, kā atļauj katras meklēšanas biežums.
 */
const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  // produkcijā bez CRON_SECRET aizvērts (drošības audits 2026-11-28); izstrādē var bez tā
  if ((secret || process.env.NODE_ENV === "production") && (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  if (running) return Response.json({ skipped: "running" }, { status: 409 });
  if (Date.now() - lastRun < 5 * 60_000) return Response.json({ skipped: "too-soon" });
  running = true;
  lastRun = Date.now();
  try {
    return Response.json(await runCronRound());
  } catch (err) {
    console.error("Paziņojumu kārta neizdevās:", err);
    return Response.json({ error: "failed" }, { status: 500 });
  } finally {
    running = false;
  }
}

export const GET = handle;
export const POST = handle;
