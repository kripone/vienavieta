import { headers } from "next/headers";
import { clientIp, overLimit } from "@/lib/client-ip";
import { VIN_CHECK } from "@/lib/constants";
import { cachedVinReport, isValidVin, normalizeVin, runVinCheck, saveVinReport, vinChecksToday } from "@/lib/vin-check";

export const maxDuration = 150;

/** POST /api/vin { vin, lang } → { token } (atskaite /vin-parbaude/atskaite/<token>). Kešs pēc VIN jaucējvērtības. */
export async function POST(req: Request) {
  if (process.env.VIN_CHECK === "off") return Response.json({ error: "off" }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { vin?: string; lang?: string };
  const vin = normalizeVin(String(body.vin ?? ""));
  const lang = ["lv", "en", "ru", "lt"].includes(String(body.lang)) ? String(body.lang) : "lv";
  if (!isValidVin(vin)) return Response.json({ error: "invalid" }, { status: 400 });

  const hit = await cachedVinReport(vin, lang);
  if (hit) return Response.json({ token: hit.token, cached: true });

  if (!process.env.GEMINI_API_KEY) return Response.json({ error: "unavailable" }, { status: 503 });
  const ip = clientIp(await headers());
  if (overLimit("vin", ip, VIN_CHECK.PER_IP_DAY, 86_400_000)) return Response.json({ error: "limit" }, { status: 429 });
  if ((await vinChecksToday()) >= VIN_CHECK.DAILY_MAX) return Response.json({ error: "budget" }, { status: 429 });

  const report = await runVinCheck(vin, lang);
  if (report.error && !report.own.length) return Response.json({ error: "failed" }, { status: 502 });
  const token = await saveVinReport(vin, report);
  return Response.json({ token });
}
