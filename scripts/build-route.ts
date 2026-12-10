/**
 * Reads the tools the expeditions hand out (src/config/expeditions.ts) from data/tools.json into
 * src/config/route-data.json: rarity, Mining Speed and icon (data/icons.json). Runs as part of `npm run content`.
 * Fails if a tool isn't in the data.
 */
import fs from "node:fs";
import path from "node:path";
import { EXPEDITIONS } from "../src/config/expeditions";
import type { McIconSpec } from "../src/lib/types";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));

interface RawTool { id: string; name: string; rarity: string; stats?: Record<string, number> }

const tools: RawTool[] = read("tools.json");
const iconFile = path.join(ROOT, "data", "icons.json");
const icons: Record<string, McIconSpec> = fs.existsSync(iconFile) ? JSON.parse(fs.readFileSync(iconFile, "utf8")).icons : {};
const out: { tools: Record<string, { rarity: string; miningSpeed: number | null; icon: McIconSpec | null }> } = { tools: {} };
const missing: string[] = [];

for (const ex of EXPEDITIONS) {
  for (const u of ex.upgrades) {
    const t = tools.find((x) => x.name === u.name);
    if (!t) {
      missing.push(`tool "${u.name}"`);
      continue;
    }
    out.tools[u.name] = { rarity: t.rarity, miningSpeed: t.stats?.["Mining Speed"] ?? null, icon: icons[t.id] ?? null };
  }
}

if (missing.length) {
  console.error(`route: not in /data: ${missing.join(", ")}`);
  process.exit(1);
}
const file = path.join(ROOT, "src", "config", "route-data.json");
fs.writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(`route: ${Object.keys(out.tools).length} tools → src/config/route-data.json`);
