/**
 * Step 1 of the loader: /data → generated/content.json (no database needed).
 *   npm run content            (build + print a report)
 * Then `npm run load` pushes generated/content.json into Supabase.
 */
import fs from "node:fs";
import path from "node:path";
import { readData, buildEntities, type Entity } from "./content/entities";
import { computeMentions, seedPicks, weightOf } from "./content/signals";
import { generatePrompts } from "./content/generators";
import { buildAliases } from "./content/aliases";
import { buildIslands } from "./content/islands";

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(ROOT, "generated");

export function buildContent() {
  const raw = readData(DATA);
  const idx = buildEntities(raw);
  computeMentions(raw, idx);
  // real-world popularity, if fetched (npm run popularity); optional so the build works without it
  const popFile = path.join(DATA, "popularity.json");
  if (fs.existsSync(popFile)) {
    const pop = JSON.parse(fs.readFileSync(popFile, "utf8")) as { wiki: Record<string, number>; auctions: Record<string, number> };
    for (const e of idx.all.values()) {
      e.signals.wiki = pop.wiki[e.id] ?? 0;
      e.signals.auctions = pop.auctions[e.id] ?? 0;
    }
  }
  // real Minecraft icons (npm run icons); optional, the UI falls back to drawn ones
  const iconFile = path.join(DATA, "icons.json");
  if (fs.existsSync(iconFile)) {
    const { icons } = JSON.parse(fs.readFileSync(iconFile, "utf8")) as { icons: Record<string, Entity["icon"]> };
    for (const e of idx.all.values()) e.icon = icons[e.id] ?? null;
  }
  const { prompts, skipped } = generatePrompts(raw, idx);
  // only ship entities that are answers somewhere (keeps the DB small)
  const used = new Set(prompts.flatMap((p) => p.answers));
  const { aliases, unresolved } = buildAliases(idx, used);
  const islands = buildIslands(raw);

  const entities: Entity[] = [...idx.all.values()].filter((e) => used.has(e.id));

  const promptRows = prompts.map((p) => {
    const ents = p.answers.map((id) => idx.all.get(id)!);
    const seeds = seedPicks(ents);
    return { ...p, answers: p.answers.map((id) => ({ id, seed: seeds.get(id)! })) };
  });

  // a global name list (all entities, not only used ones) so the game can say "Hyperion isn't a bow"
  const names = [...idx.all.values()]
    .filter((e) => e.norm && !e.legacy)
    .map((e) => ({ id: e.id, name: e.name, norm: e.norm, kind: e.kind, rarity: e.rarity, type: e.type }));

  return { entities, prompts: promptRows, skipped, aliases, unresolved, islands, names, idx };
}

if (require.main === module) {
  const c = buildContent();
  fs.mkdirSync(OUT, { recursive: true });
  const out = {
    builtAt: new Date().toISOString(),
    entities: c.entities.map((e) => ({ ...e, weight: +weightOf(e).toFixed(4) })),
    prompts: c.prompts,
    aliases: c.aliases,
    islands: c.islands,
    names: c.names,
  };
  fs.writeFileSync(path.join(OUT, "content.json"), JSON.stringify(out));
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ skipped: c.skipped, unresolvedAliases: c.unresolved }, null, 1));

  const fam = new Map<string, number>();
  for (const p of c.prompts) fam.set(p.family, (fam.get(p.family) ?? 0) + 1);
  console.log(`entities used as answers: ${c.entities.length} (of ${c.idx.all.size})`);
  console.log(`prompts: ${c.prompts.length}  (skipped for <min or >max answers: ${c.skipped.length})`);
  console.log("by family:", Object.fromEntries([...fam].sort((a, b) => b[1] - a[1])));
  console.log(`aliases: ${c.aliases.length} (seed ${c.aliases.filter((a) => a.source === "seed").length}, auto ${c.aliases.filter((a) => a.source === "auto").length})`);
  if (c.unresolved.length) console.log("UNRESOLVED slang (target not in data):", c.unresolved);
  console.log(`islands: ${c.islands.length}`);
  console.log(`written: ${path.join(OUT, "content.json")}`);
}
