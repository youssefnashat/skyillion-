/**
 * Fetches every mob's SkyBlock mob types from the Hypixel SkyBlock Wiki and saves them to
 * data/mob_types_wiki.json.   npm run mobtypes   (then `npm run load`)
 *
 * Source: https://hypixelskyblock.minecraft.wiki/w/Mob_Types (CC BY-NC-SA 3.0). Each type has a list
 * subpage ("Mob Types/List/Undead"); every row there gives the mob's name and all of its types.
 * A mob can have several types (Undead Skeleton is Undead and Skeletal), and the data export
 * sometimes lists only one, so the builder takes the union of both.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data", "mob_types_wiki.json");
const API = "https://hypixelskyblock.minecraft.wiki/api.php";
const TYPES = [
  "Airborne", "Animal", "Aquatic", "Arcane", "Arthropod", "Construct", "Critter", "Cubic", "Elusive", "Ender", "Frozen",
  "Glacial", "Humanoid", "Infernal", "Magmatic", "Mythological", "Pest", "Shielded", "Skeletal", "Spooky", "Subterranean",
  "Timid", "Undead", "Wither", "Woodland",
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const decode = (s: string) =>
  s.replace(/&#95;/g, "_").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

async function listPage(type: string): Promise<string> {
  const q = new URLSearchParams({ action: "parse", page: `Mob Types/List/${type}`, prop: "text", format: "json" });
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`${API}?${q}`, { headers: { "user-agent": "skyillion-content-script" } });
    if (res.ok) {
      const j = await res.json();
      if (j.parse?.text?.["*"]) return j.parse.text["*"];
    }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`could not read the ${type} list`);
}

async function main() {
  const mobs: Record<string, string[]> = {};
  for (const type of TYPES) {
    const html = await listPage(type);
    let rows = 0;
    for (const row of html.split(/<tr[ >]/).slice(1)) {
      const cells = row.split(/<td[ >]/).slice(1);
      if (cells.length < 3) continue;
      // name cell: the last link's text ("Undead Skeleton"); types cell: links titled "X (Mob Type)"
      const names = [...cells[1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => decode(m[1]).trim());
      const name = names[names.length - 1];
      // links vary ("Undead (Mob Type)" or just "Airborne"), so read the cell's visible text: "Airborne, Ender, Arcane"
      const text = decode(cells[2].replace(/<[^>]+>/g, " ")).replace(/&#x[0-9a-f]+;/gi, " ");
      const types = TYPES.filter((t) => new RegExp(`\\b${t}\\b`).test(text));
      if (!name || !types.length) continue;
      mobs[name] = [...new Set([...(mobs[name] ?? []), ...types])];
      rows++;
    }
    console.log(`${type}: ${rows} mobs`);
    await sleep(1500);
  }
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        source: "https://hypixelskyblock.minecraft.wiki/w/Mob_Types (CC BY-NC-SA 3.0)",
        mobs,
      },
      null,
      1,
    ),
  );
  console.log(`${Object.keys(mobs).length} mobs written to ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
