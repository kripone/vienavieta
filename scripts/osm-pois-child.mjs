// OSM objektu atlase no .osm.pbf atsevišķā procesā (lai neaizņem web servera notikumu cilpu; 2026-12-18).
// Lietošana: node scripts/osm-pois-child.mjs <ievade.osm.pbf> <izvade.json> '<kategorijas JSON>'
// kategorijas: [{ key, tags: { amenity: ["school"] } }, ...]. Izvade: [{ id, kind, name, lat, lon }].
import { writeFile } from "node:fs/promises";
import { createOSMStream } from "osm-pbf-parser-node";

const [, , input, output, kindsJson] = process.argv;
const kinds = JSON.parse(kindsJson);
const kindOf = (tags) => {
  if (!tags) return null;
  for (const k of kinds) for (const [key, vals] of Object.entries(k.tags)) if (vals.includes(tags[key])) return k.key;
  return null;
};
const nameOf = (t) => (t["name:lv"] || t.name || "").slice(0, 120) || null;
const keys = [...new Set(kinds.flatMap((k) => Object.keys(k.tags))), "name", "name:lv"];

const rows = [];
const ways = [];
const need = new Set();
for await (const it of createOSMStream(input, { withInfo: false, withTags: { node: keys, way: keys, relation: false } })) {
  if (it.type === "relation") break; // relācijas nāk beigās
  const kind = kindOf(it.tags);
  if (!kind) continue;
  if (it.type === "node") rows.push({ id: `${kind}:n${it.id}`, kind, name: nameOf(it.tags), lat: it.lat, lon: it.lon });
  else if (it.type === "way" && it.refs?.length) {
    ways.push({ id: it.id, kind, name: nameOf(it.tags), refs: it.refs });
    for (const r of it.refs) need.add(r);
  }
}
const coords = new Map();
if (need.size) {
  for await (const it of createOSMStream(input, { withInfo: false, withTags: false })) {
    if (!it.type) continue; // galvene
    if (it.type !== "node") break; // punkti nāk pirmie
    if (need.has(it.id)) coords.set(it.id, [it.lat, it.lon]);
  }
}
for (const w of ways) {
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180, n = 0;
  for (const r of w.refs) {
    const c = coords.get(r);
    if (!c) continue;
    n++;
    minLat = Math.min(minLat, c[0]); maxLat = Math.max(maxLat, c[0]);
    minLon = Math.min(minLon, c[1]); maxLon = Math.max(maxLon, c[1]);
  }
  if (n) rows.push({ id: `${w.kind}:w${w.id}`, kind: w.kind, name: w.name, lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2 });
}
await writeFile(output, JSON.stringify(rows));
