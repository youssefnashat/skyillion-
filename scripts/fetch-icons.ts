/**
 * Real Minecraft/SkyBlock icons for every answer, from the NEU repo.   npm run icons [-- <NEU-REPO dir>]
 *
 *  - Heads (pets, NPCs, most SkyBlock items): the skin URL on textures.minecraft.net, from the item's
 *    SkullOwner texture. The browser draws the head from it (src/components/McIcon.tsx).
 *  - Everything else: the vanilla item or block texture for the item's Minecraft id, downloaded once
 *    into public/mc/ from InventivetalentDev/minecraft-assets (Minecraft 1.21.10). Leather armour
 *    keeps its dye colour.
 *  - Mobs without a NEU entry get the spawn egg of the vanilla mob their name suggests.
 *
 * Writes data/icons.json (entity id → icon). `npm run content` then puts the icons on the answers.
 * Textures © Mojang; head skins belong to their creators. Used with the project owner's decision.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildEntities, mobBase, readData, slug } from "./content/entities";
import { MINING_TOOLS } from "../src/config/expeditions";

/* eslint-disable @typescript-eslint/no-explicit-any */
const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public", "mc");
const ASSETS = "https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.10/assets/minecraft/textures";

export type IconSpec = { skin: string } | { tex: string; tint?: string; overlay?: string };

function neuDir(): string {
  const arg = process.argv[2];
  if (arg) return arg;
  const dir = path.join(os.tmpdir(), "skyillion-neu-repo");
  if (!fs.existsSync(dir)) execFileSync("git", ["clone", "--depth", "1", "https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO", dir], { stdio: "inherit" });
  else execFileSync("git", ["-C", dir, "pull", "--ff-only", "-q"], { stdio: "inherit" });
  return dir;
}

const neu = neuDir();
const neuItem = (id: string): any | null => {
  const f = path.join(neu, "items", `${id}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
};

/** Textures to fetch: "item/iron_sword" etc. Filled as icons are resolved, downloaded at the end. */
const wanted = new Set<string>();
const existsCache = new Map<string, boolean>();
async function remoteExists(p: string): Promise<boolean> {
  if (existsCache.has(p)) return existsCache.get(p)!;
  const local = path.join(PUBLIC, `${p}.png`);
  let ok = fs.existsSync(local);
  if (!ok) ok = (await fetch(`${ASSETS}/${p}.png`, { method: "HEAD" })).ok;
  existsCache.set(p, ok);
  return ok;
}

/** The texture for a Minecraft id: the item texture, else the block's (or its side/front/top). */
async function textureFor(mcId: string): Promise<string | null> {
  const n = mcId.replace(/^minecraft:/, "");
  const tries = [`item/${n}`, `block/${n}`, `block/${n}_side`, `block/${n}_front`, `block/${n}_top`, `item/${n}_00`];
  // panes and walls show the block they're made of
  const base = n.replace(/_pane$/, "").replace(/_(slab|stairs|wall|fence|fence_gate|button|pressure_plate)$/, "");
  if (base !== n) tries.push(`block/${base}`, `block/${base}s`, `block/${base}_planks`);
  for (const t of tries) if (await remoteExists(t)) return t;
  return null;
}

const SKULL_TYPES: Record<number, string> = { 0: "entity/skeleton/skeleton", 1: "entity/skeleton/wither_skeleton", 2: "entity/zombie/zombie", 4: "entity/creeper/creeper" };

/** Icon for a NEU item file. */
async function iconOf(d: any): Promise<IconSpec | null> {
  const tag: string = d.nbttag ?? "";
  const value = tag.match(/Value:"([A-Za-z0-9+/=]+)"/)?.[1];
  if (value) {
    try {
      const url: string | undefined = JSON.parse(Buffer.from(value, "base64").toString("utf8")).textures?.SKIN?.url;
      if (url) return { skin: `https://textures.minecraft.net/texture/${url.split("/").pop()}` };
    } catch {}
  }
  const id: string = d.itemid ?? "";
  if (/skull|player_head/.test(id)) {
    const t = SKULL_TYPES[d.damage ?? 3];
    if (t) {
      wanted.add(t);
      return { skin: `/mc/${t}.png` };
    }
    return null;
  }
  const tex = await textureFor(id);
  if (!tex) return null;
  wanted.add(tex);
  if (/^minecraft:leather_/.test(id)) {
    const c = tag.match(/\bcolor:(\d+)/)?.[1];
    const overlay = `${tex}_overlay`;
    if (await remoteExists(overlay)) wanted.add(overlay);
    return { tex, tint: `#${Number(c ?? 10511680).toString(16).padStart(6, "0")}`, overlay };
  }
  return { tex };
}

/** Spawn eggs for mobs NEU has no item for, by a word in the mob's name. Most specific first. */
const EGGS: [RegExp, string][] = [
  [/wither skeleton/, "wither_skeleton"], [/cave spider/, "cave_spider"], [/magma|lava|blaze/, "blaze"], [/zombie villager/, "zombie_villager"],
  [/pigman|piglin/, "zombified_piglin"], [/zombie|ghoul|undead|revenant|crypt/, "zombie"], [/skeleton|skeletor|bone/, "skeleton"],
  [/spider|tarantula|broodfather|arachne/, "spider"], [/creeper/, "creeper"], [/enderman|voidling|zealot|seraph|ender/, "enderman"],
  [/dragon/, "ender_dragon"], [/wither/, "wither"], [/slime/, "slime"], [/wolf|sven|hound|pup/, "wolf"], [/witch/, "witch"],
  [/ghast/, "ghast"], [/guardian/, "guardian"], [/silverfish|worm|mite/, "silverfish"], [/golem|automaton|walker/, "iron_golem"],
  [/sheep/, "sheep"], [/cow|moo/, "cow"], [/chicken|bird/, "chicken"], [/rabbit|bunny/, "rabbit"], [/squid/, "squid"], [/bat/, "bat"],
  [/horse|horseman/, "horse"], [/yeti|bear/, "polar_bear"], [/shark|fish|piranha|carrot king|sea/, "cod"], [/goblin|dwarf|miner|archaeologist/, "piglin"],
  [/pig/, "pig"], [/frog/, "frog"], [/fox/, "fox"], [/bee/, "bee"], [/cat|kitty/, "cat"], [/parrot/, "parrot"], [/turtle/, "turtle"],
  [/rat|mouse/, "silverfish"], [/fly|mosquito|dragonfly|locust|beetle|cricket|moth|mantis/, "bee"],
];

async function eggFor(name: string): Promise<IconSpec | null> {
  const n = name.toLowerCase();
  for (const [re, mob] of EGGS)
    if (re.test(n)) {
      const t = `item/${mob}_spawn_egg`;
      if (await remoteExists(t)) {
        wanted.add(t);
        return { tex: t };
      }
    }
  return null;
}

async function main() {
  const raw = readData(path.join(ROOT, "data"));
  const idx = buildEntities(raw);

  // NEU file ids behind each kind of answer
  const npcIds = new Map<string, string>();
  for (const n of raw.npcs) npcIds.set(slug(mobBase(String(n.name).replace(/\s*\(Rift NPC\)$/, ""))), n.id);
  const mobIds = new Map<string, string[]>();
  for (const m of raw.mobs) {
    const k = slug(mobBase(m.name));
    mobIds.set(k, [...(mobIds.get(k) ?? []), m.id]);
  }
  const mayorIds = new Map<string, string>();
  for (const m of raw.mayors) mayorIds.set(slug(m.name), m.id);
  const sets = new Map<string, string[]>(raw.armorSets.map((s: any) => [s.set_id, s.pieces]));
  const PIECE_ORDER = ["CHESTPLATE", "HELMET", "LEGGINGS", "BOOTS"];

  const candidates = (id: string): string[] => {
    const [kind, rest = "", extra] = id.split(":");
    switch (kind) {
      case "SET":
        return [...(sets.get(rest) ?? [])].sort((a, b) => PIECE_ORDER.findIndex((p) => a.includes(p)) - PIECE_ORDER.findIndex((p) => b.includes(p)));
      case "PET":
        return [5, 4, 3, 2, 1, 0].map((t) => `${rest};${t}`);
      case "MOB":
        return mobIds.get(rest) ?? [];
      case "NPC":
        return [npcIds.get(rest.replace(/_RIFT$/, "")) ?? ""].filter(Boolean);
      case "MAYOR":
      case "PERK":
        return [mayorIds.get(rest) ?? ""].filter(Boolean);
      case "RUNE":
        return [3, 2, 1].map((t) => `${rest};${t}`);
      default:
        return extra === undefined && !rest ? [kind] : [id];
    }
  };

  const icons: Record<string, IconSpec> = {};
  const ids = [...idx.all.values()].map((e) => ({ id: e.id, name: e.name, kind: e.kind }));
  for (const t of MINING_TOOLS) {
    const tool = raw.tools.find((x: any) => x.name === t.name);
    if (tool) ids.push({ id: tool.id, name: t.name, kind: "item" });
  }
  let n = 0;
  for (const e of ids) {
    let icon: IconSpec | null = null;
    for (const c of candidates(e.id)) {
      const d = neuItem(c);
      if (d && (icon = await iconOf(d))) break;
    }
    if (!icon && e.kind === "mob") icon = await eggFor(e.name);
    if (icon) icons[e.id] = icon;
    if (++n % 250 === 0) process.stdout.write(`\ricons: ${n}/${ids.length}`);
  }

  // textures the UI uses directly (menu icons, Lift ores, scene blocks)
  for (const t of UI_TEXTURES) wanted.add(t);

  // download what's missing, 8 at a time
  const todo = [...wanted].filter((t) => !fs.existsSync(path.join(PUBLIC, `${t}.png`)));
  for (let i = 0; i < todo.length; i += 8)
    await Promise.all(
      todo.slice(i, i + 8).map(async (t) => {
        const res = await fetch(`${ASSETS}/${t}.png`);
        if (!res.ok) return console.warn(`\nmissing texture: ${t}`);
        fs.mkdirSync(path.dirname(path.join(PUBLIC, `${t}.png`)), { recursive: true });
        fs.writeFileSync(path.join(PUBLIC, `${t}.png`), Buffer.from(await res.arrayBuffer()));
      }),
    );

  const kinds: Record<string, [number, number]> = {};
  for (const e of ids) (kinds[e.kind] ??= [0, 0])[icons[e.id] ? 0 : 1]++;
  fs.writeFileSync(path.join(ROOT, "data", "icons.json"), JSON.stringify({ source: "NotEnoughUpdates-REPO + Minecraft 1.21.10 textures", icons }));
  console.log(`\nicons: ${Object.keys(icons).length}/${ids.length} answers have one; ${todo.length} textures downloaded (${wanted.size} used)`);
  for (const [k, [y, no]] of Object.entries(kinds)) console.log(`  ${k}: ${y} with icon, ${no} without`);
}

/** Textures the UI itself uses (see src/lib/mc.ts). */
const UI_TEXTURES = [
  "block/command_block_front", "item/arrow", "item/barrier", "item/bundle", "item/villager_spawn_egg",
  ...["bundle", "diamond_sword", "golden_sword", "experience_bottle", "blaze_powder", "writable_book", "bone", "nether_star", "rotten_flesh", "emerald", "iron_chestplate", "wolf_spawn_egg", "lead", "name_tag", "filled_map", "zombie_spawn_egg", "cod_spawn_egg", "compass_00", "painting", "enchanted_book"].map((n) => `item/${n}`),
  "item/diamond_pickaxe", "item/golden_sword", "item/book", "item/paper", "item/clock_00", "block/black_stained_glass",
  "entity/skeleton/skeleton",
  "block/grass_block_side", "block/gold_ore", "block/coal_ore", "block/lapis_ore", "block/redstone_ore", "block/emerald_ore", "block/diamond_ore",
  "block/obsidian", "block/prismarine_bricks", "block/amethyst_block", "block/packed_ice",
  "block/dirt", "block/stone", "block/gravel", "block/granite", "block/mossy_cobblestone", "block/blackstone", "block/redstone_block",
  "block/azalea_leaves", "block/magma", "block/blue_ice", "block/deepslate", "block/tuff", "block/calcite", "block/smooth_basalt",
];

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
