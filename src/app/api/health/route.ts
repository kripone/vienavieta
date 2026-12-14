import { sql } from "drizzle-orm";
import { db, withDbRetry } from "@/db";

export const dynamic = "force-dynamic";

/** Veselības pārbaude hostingam un uzraudzībai. */
export async function GET() {
  try {
    // Īslaicīgs DB pārtraukums nedrīkst uzreiz dot 503 — mēģina vēlreiz.
    await withDbRetry(() => db.execute(sql`select 1`));
    return Response.json({ ok: true, db: "ok" });
  } catch {
    return Response.json({ ok: false, db: "unreachable" }, { status: 503 });
  }
}
