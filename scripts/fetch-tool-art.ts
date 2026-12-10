/**
 * The expedition tools' real SkyBlock textures (Hypixel's own pickaxe and drill art, which vanilla
 * textures don't have), from the item images on the Hypixel SkyBlock wiki. Saved under
 * public/mc/sb/ as 16×16 PNGs (the wiki's are 10× upscaled; animated ones keep their first frame,
 * so Divan's Drill is ~1 KB instead of ~800 KB) and written into data/icons.json for each tool. Runs as part of `npm run icons`.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { EXPEDITIONS } from "../src/config/expeditions";

const ROOT = path.resolve(__dirname, "..");
const API = "https://hypixelskyblock.minecraft.wiki/api.php";
const UA = { "user-agent": "skyillion-build/1.0" };

async function main() {
  const tools: { id: string; name: string }[] = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "tools.json"), "utf8"));
  const iconFile = path.join(ROOT, "data", "icons.json");
  const data = JSON.parse(fs.readFileSync(iconFile, "utf8"));
  const names = [...new Set(EXPEDITIONS.flatMap((e) => e.upgrades.map((u) => u.name)))];
  const titles = names.map((n) => `File:${n.replace(/ /g, "_")}.png`).join("|");
  const res = await fetch(`${API}?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(titles)}`, { headers: UA });
  const pages = Object.values((await res.json()).query.pages) as { title: string; imageinfo?: { url: string }[] }[];
  fs.mkdirSync(path.join(ROOT, "public", "mc", "sb"), { recursive: true });
  const missing: string[] = [];
  for (const name of names) {
    const page = pages.find((p) => p.title.replace(/^File:/, "").replace(/\.(png|gif)$/, "") === name);
    const tool = tools.find((t) => t.name === name);
    const url = page?.imageinfo?.[0]?.url;
    if (!url || !tool) {
      missing.push(name);
      continue;
    }
    const img = await fetch(url, { headers: UA });
    if (!img.ok) {
      missing.push(name);
      continue;
    }
    const png = await sharp(Buffer.from(await img.arrayBuffer()), { pages: 1 }).resize(16, 16, { kernel: "nearest" }).png().toBuffer();
    fs.writeFileSync(path.join(ROOT, "public", "mc", "sb", `${tool.id}.png`), png);
    data.icons[tool.id] = { tex: `/mc/sb/${tool.id}.png` };
  }
  fs.writeFileSync(iconFile, JSON.stringify(data));
  console.log(`tool art: ${names.length - missing.length}/${names.length} from the wiki${missing.length ? `; kept the vanilla texture for ${missing.join(", ")}` : ""}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
