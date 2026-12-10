/**
 * Generates the prompt bank from data tags. Every prompt has a stable `key` so re-running the loader
 * keeps the admin's approvals/edits. Answers are entity ids, deduplicated by normalised name.
 */
import { GAME } from "../../src/config/game";
import { normalize } from "../../src/lib/normalize";
import { mobBase, type EntityIndex, type RawData } from "./entities";
import { resolveDropId } from "./signals";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface GeneratedPrompt {
  key: string;
  family: string;
  text: string;
  answers: string[];
}

const RARITIES = ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"];
const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** "Crystal Hollows" → "the Crystal Hollows"; "Spider's Den", "The End" stay as they are. */
const place = (island: string) =>
  island === "Private Island" ? "your Private Island" : /^The |'s /.test(island) ? island : `the ${island}`;
const an = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

/** Stats that are bookkeeping, not real stats. */
const STAT_BLACKLIST = new Set([
  "Gear Score", "Obtained", "Max Bonus", "Next Upgrade", "Piece Bonus", "Hearts", "Shot Cooldown",
  "Vitality Cost", "Fuel", "Coin Cost", "Berserk", "Healer", "Mage", "Tank", "Archer", "Blaze Rod Collection",
  "Damage", "Kills", "Tier", "Level", "Mana Cost", "Cooldown",
]);

export function generatePrompts(d: RawData, idx: EntityIndex): { prompts: GeneratedPrompt[]; skipped: { key: string; text: string; count: number }[] } {
  const prompts: GeneratedPrompt[] = [];
  const skipped: { key: string; text: string; count: number }[] = [];
  const E = (id: string) => idx.all.get(id);

  /** allowLegacy: only for prompts specifically about legacy or fire-sale items. */
  const emit = (family: string, key: string, text: string, ids: Iterable<string | null | undefined>, allowLegacy = false, hint?: string) => {
    const seen = new Set<string>();
    const answers: string[] = [];
    for (const id of ids) {
      if (!id) continue;
      const e = E(id);
      if (!e || !e.norm) continue;
      if (e.legacy && !allowLegacy) continue;
      if (seen.has(e.norm)) continue; // one answer per name
      seen.add(e.norm);
      answers.push(e.id);
    }
    const fullKey = `${family}:${key}`;
    if (answers.length < GAME.minAnswersPerPrompt || answers.length > GAME.maxAnswersPerPrompt) {
      skipped.push({ key: fullKey, text, count: answers.length });
      return;
    }
    prompts.push({ key: fullKey, family, text, answers, ...(hint ? { hint } : {}) });
  };

  // ---------- gear by category / type / rarity
  const gear: { cat: string; label: string; rows: any[] }[] = [
    { cat: "weapon", label: "weapon", rows: d.weapons },
    { cat: "accessory", label: "accessory", rows: d.accessories },
    { cat: "equipment", label: "piece of equipment (necklace, cloak, belt, gloves or bracelet)", rows: d.equipment },
    { cat: "tool", label: "tool", rows: d.tools },
  ];
  for (const g of gear) {
    for (const r of RARITIES)
      emit("cat_rarity", `${g.cat}:${r}`, `Name ${an(title(r))} ${g.label}`, g.rows.filter((x) => x.rarity === r).map((x) => x.id));
    emit("dungeon", g.cat, `Name a dungeon ${g.label}`, g.rows.filter((x) => x.dungeon).map((x) => x.id));
    for (const r of RARITIES)
      emit("dungeon_rarity", `${g.cat}:${r}`, `Name ${an(title(r))} dungeon ${g.label}`, g.rows.filter((x) => x.dungeon && x.rarity === r).map((x) => x.id));
  }

  // base item types (DUNGEON/SLAYER prefixes folded in): "Name a sword", "Name a Legendary sword"
  const TYPE_TEXT: Record<string, string> = {
    SWORD: "sword", BOW: "bow", WAND: "wand", LONGSWORD: "longsword",
    HELMET: "helmet", CHESTPLATE: "chestplate", LEGGINGS: "pair of leggings", BOOTS: "pair of boots",
    NECKLACE: "necklace", CLOAK: "cloak", BELT: "belt", GLOVES: "pair of gloves", BRACELET: "bracelet",
    PICKAXE: "pickaxe", DRILL: "drill", AXE: "axe", "FISHING ROD": "fishing rod", "FARMING TOOL": "farming tool",
    SHOVEL: "shovel", HOE: "hoe",
  };
  const allGear = [...d.weapons, ...d.armorPieces, ...d.equipment, ...d.tools];
  const baseType = (t: string) => (t ?? "").replace(/^(DUNGEON|SLAYER) /, "");
  for (const [t, label] of Object.entries(TYPE_TEXT)) {
    const rows = allGear.filter((x) => baseType(x.type) === t);
    emit("type", t, `Name ${an(label)}`, rows.map((x) => x.id));
    for (const r of RARITIES)
      emit("type_rarity", `${t}:${r}`, label.startsWith("pair of ") ? `Name a pair of ${title(r)} ${label.slice(8)}` : `Name ${an(title(r))} ${label}`, rows.filter((x) => x.rarity === r).map((x) => x.id));
  }
  emit("type", "SLAYER SWORD", "Name a slayer sword", d.weapons.filter((x) => x.type === "SLAYER SWORD").map((x) => x.id));
  emit("ability", "shortbow", "Name a shortbow", d.weapons.filter((x) => (x.abilities ?? []).some((a: any) => a.kind === "Shortbow")).map((x) => x.id));

  // armor sets
  const sets = d.armorSets.filter((s) => s.is_full_set);
  const setId = (s: any) => idx.setById.get(s.set_id);
  for (const r of RARITIES)
    emit("set_rarity", r, `Name ${an(title(r))} armor set`, sets.filter((s) => (s.rarities ?? []).includes(r)).map(setId));
  emit("dungeon", "armor_set", "Name a dungeon armor set", sets.filter((s) => s.dungeon).map(setId));

  // stats: "Name a weapon that gives Crit Damage", "Name an armor set with Mining Fortune"
  const pieceById = new Map<string, any>(d.armorPieces.map((a) => [a.id, a]));
  const statRows: { cat: string; label: string; rows: { id: string | undefined; stats: Record<string, number> }[] }[] = [
    { cat: "weapon", label: "weapon", rows: d.weapons.map((x) => ({ id: x.id, stats: x.stats })) },
    { cat: "accessory", label: "accessory", rows: d.accessories.map((x) => ({ id: x.id, stats: x.stats })) },
    { cat: "equipment", label: "piece of equipment", rows: d.equipment.map((x) => ({ id: x.id, stats: x.stats })) },
    { cat: "tool", label: "tool", rows: d.tools.map((x) => ({ id: x.id, stats: x.stats })) },
    {
      cat: "armor_set",
      label: "armor set",
      rows: sets.map((s) => ({
        id: setId(s),
        stats: Object.assign({}, ...(s.pieces as string[]).map((p) => pieceById.get(p)?.stats ?? {})),
      })),
    },
  ];
  for (const g of statRows) {
    const statNames = new Set(g.rows.flatMap((r) => Object.keys(r.stats ?? {})));
    for (const st of statNames) {
      if (STAT_BLACKLIST.has(st)) continue;
      emit("stat", `${g.cat}:${st}`, `Name ${an(g.label)} that gives ${st}`, g.rows.filter((r) => (r.stats?.[st] ?? 0) > 0).map((r) => r.id));
    }
  }

  // requirements: slayers, dungeons, Kuudra, HOTM, skills (gear only)
  const gearAll = [...d.weapons, ...d.armorPieces, ...d.accessories, ...d.equipment, ...d.tools];
  const reqHas = (x: any, re: RegExp) => (x.requirements ?? []).some((r: string) => re.test(r));
  /** armor pieces → their set when the piece belongs to a full set, so "Name an item that requires X" accepts "Shadow Assassin". */
  const setOfPiece = new Map<string, string>();
  for (const s of sets) for (const p of s.pieces) setOfPiece.set(p, setId(s)!);
  const gearIds = (rows: any[]) => rows.map((x) => setOfPiece.get(x.id) ?? x.id);
  for (const sl of ["Zombie", "Wolf", "Spider", "Enderman", "Blaze", "Vampire"])
    emit("slayer", sl, `Name an item that requires ${sl} Slayer`, gearIds(gearAll.filter((x) => reqHas(x, new RegExp(`${sl} Slayer`)))));
  emit("req", "catacombs_floor", "Name an item that requires a Catacombs floor completion", gearIds(gearAll.filter((x) => reqHas(x, /Catacombs Floor|Master Mode/))));
  emit("req", "floor7", "Name an item that requires Floor VII completion", gearIds(gearAll.filter((x) => reqHas(x, /Floor VII/))));
  emit("req", "kuudra", "Name an item that requires a Kuudra tier completion", gearIds(gearAll.filter((x) => reqHas(x, /Kuudra/))));
  emit("req", "hotm", "Name an item that requires Heart of the Mountain", gearIds(gearAll.filter((x) => reqHas(x, /Heart of the Mountain/))));
  emit("req", "catacombs_skill", "Name an item that requires Catacombs Skill", gearIds(gearAll.filter((x) => reqHas(x, /Catacombs Skill/))));
  for (const sk of ["Combat", "Mining", "Farming", "Fishing", "Foraging", "Garden"])
    emit("req", `skill:${sk}`, sk === "Garden" ? "Name an item that requires a Garden level" : `Name an item that requires ${sk} Skill`,
      gearIds(gearAll.filter((x) => reqHas(x, sk === "Garden" ? /Garden Level/ : new RegExp(`${sk} Skill`)))));

  // ---------- pets
  const SKILLS = ["COMBAT", "MINING", "FARMING", "FISHING", "FORAGING", "ALCHEMY", "ENCHANTING"];
  for (const sk of SKILLS)
    emit("pet_skill", sk, `Name a pet with the ${title(sk)} skill`, d.pets.filter((p) => String(p.skill ?? "").toUpperCase() === sk).map((p) => idx.petById.get(p.id)));
  for (const r of RARITIES)
    emit("pet_rarity", r, `Name a pet that comes in ${title(r)} rarity`, d.pets.filter((p) => (p.rarities ?? []).includes(r)).map((p) => idx.petById.get(p.id)));

  // ---------- mobs
  const mobId = (name: string) => idx.mobByName.get(normalize(mobBase(name)));
  const ISLAND_ALIAS: Record<string, string> = { Garden: "The Garden", Dungeon: "The Catacombs", Catacombs: "The Catacombs" };
  const SKIP_ISLAND = new Set(["Jerry", "Spooky Festival"]);
  const mobsByIsland = new Map<string, Set<string>>();
  const addMI = (island: string, mob: string) => {
    if (SKIP_ISLAND.has(island)) return;
    const i = ISLAND_ALIAS[island] ?? island;
    if (!mobsByIsland.has(i)) mobsByIsland.set(i, new Set());
    const id = mobId(mob);
    if (id) mobsByIsland.get(i)!.add(id);
  };
  for (const m of d.mobs) for (const i of m.islands ?? []) addMI(i, m.name);
  for (const b of Object.values(d.bestiary)) for (const m of b.mobs) addMI(b.island, m);
  for (const [island, ids] of mobsByIsland) emit("mob_island", island, `Name a mob found in ${place(island)}`, ids);
  const mobTypes = new Map<string, Set<string>>();
  // from each mob's merged types (data export + wiki, see entities.ts)
  for (const e of idx.all.values()) {
    if (e.kind !== "mob") continue;
    for (const t of String(e.type ?? "").split(",").map((s: string) => s.trim())) {
      if (!t || t === "None!" || t.includes("(")) continue;
      if (!mobTypes.has(t)) mobTypes.set(t, new Set());
      mobTypes.get(t)!.add(e.id);
    }
  }
  // SkyBlock's mob types differ from Minecraft's (a Skeleton is Skeletal, not Undead), so each prompt
  // carries the type's description as a hint
  for (const [t, ids] of mobTypes) {
    const hint = MOB_TYPE_HINTS[t] ? `SkyBlock mob type: ${MOB_TYPE_HINTS[t]}` : undefined;
    emit("mob_type", t, `Name ${an(t)} mob`, ids, false, hint);
  }
  emit("mob_kind", "boss", "Name a boss", d.mobs.filter((m) => m.kind === "boss").map((m) => mobId(m.name)));
  emit("mob_kind", "miniboss", "Name a miniboss", d.mobs.filter((m) => m.kind === "miniboss").map((m) => mobId(m.name)));
  const scIds = (rows: any[]) => rows.map((s) => mobId(s.name));
  emit("sea_creature", "all", "Name a sea creature", [...d.mobs.filter((m) => m.kind === "sea creature").map((m) => mobId(m.name)), ...scIds(d.seaCreatures)]);
  for (const r of RARITIES) emit("sea_creature", `rarity:${r}`, `Name ${an(title(r))} sea creature`, scIds(d.seaCreatures.filter((s) => s.rarity === r)));
  emit("sea_creature", "lava", "Name a sea creature you fish up from lava", scIds(d.seaCreatures.filter((s) => /LAVA|MAGMA|PLHLEGBLAST/.test(s.water_type))));
  emit("sea_creature", "water", "Name a sea creature from regular water fishing", scIds(d.seaCreatures.filter((s) => s.water_type === "WATER")));
  emit("sea_creature", "crimson", "Name a Crimson Isle lava sea creature", scIds(d.seaCreatures.filter((s) => s.water_type === "LAVA_CRIMSON_ISLE")));

  // drops: "Name an item that drops from Revenant Horror" (tiers merged)
  const dropsByMob = new Map<string, Set<string>>();
  for (const m of d.mobs) {
    const base = mobBase(m.name);
    if (!dropsByMob.has(base)) dropsByMob.set(base, new Set());
    for (const v of m.variants ?? [])
      for (const dr of v.drops ?? []) {
        const id = resolveDropId(String(dr.item), idx);
        const e = id ? E(id) : null;
        if (!e || e.category === "vanilla_minecraft") continue;
        dropsByMob.get(base)!.add(e.id);
      }
  }
  for (const [mob, ids] of dropsByMob) emit("drops", mob, `Name an item that drops from ${mob}`, ids);

  // ---------- NPCs
  const npcsByIsland = new Map<string, Set<string>>();
  for (const n of d.npcs) {
    if (!n.island || n.island === "Private Island") continue;
    if (!npcsByIsland.has(n.island)) npcsByIsland.set(n.island, new Set());
    npcsByIsland.get(n.island)!.add(idx.npcById.get(n.id)!);
  }
  for (const [island, ids] of npcsByIsland) emit("npc_island", island, `Name an NPC in ${place(island)}`, ids);

  // ---------- mayors
  const mayorIds = [...idx.mayorById.values()];
  emit("mayor", "all", "Name a SkyBlock mayor", mayorIds);
  emit("mayor", "perk", "Name a mayor perk", mayorIds.flatMap((m) => idx.perksByMayor.get(m) ?? []));

  // ---------- cosmetics
  const C = d.cosmetics;
  const ids = (rows: any[]) => rows.map((x) => x.id);
  emit("cosmetic", "dye", "Name a dye", ids(C.dyes));
  emit("cosmetic", "dye_dropped", "Name a dye that drops from a mob", ids(C.dyes.filter((x: any) => x.dropped_by?.length)));
  emit("cosmetic", "dye_animated", "Name an animated dye", ids(C.dyes.filter((x: any) => x.animated)));
  emit("cosmetic", "dye_legacy", "Name a legacy dye (no longer obtainable)", ids(C.dyes.filter((x: any) => x.legacy_or_removed)), true);
  const BY_PET = new Map<string, string[]>();
  for (const s of C.pet_skins) {
    if (!s.pet) continue;
    BY_PET.set(s.pet, [...(BY_PET.get(s.pet) ?? []), s.id]);
  }
  for (const [pet, list] of BY_PET) emit("pet_skin", pet, `Name a skin for the ${pet} pet`, list);
  emit("cosmetic", "pet_skin_fire_sale", "Name a Fire Sale pet skin", ids(C.pet_skins.filter((x: any) => x.fire_sale)), true);
  emit("cosmetic", "helmet_skin_fire_sale", "Name a Fire Sale helmet skin", ids(C.helmet_skins.filter((x: any) => x.fire_sale)), true);
  emit("cosmetic", "fire_sale", "Name an item that was sold in a Fire Sale", C.fire_sale_items.map((x: any) => x.id), true);
  emit("cosmetic", "helmet_skin", "Name a helmet skin", ids(C.helmet_skins));
  emit("cosmetic", "minion_skin", "Name a minion skin", ids(C.minion_skins));
  emit("cosmetic", "barn_skin", "Name a barn skin", ids(C.barn_skins));
  emit("cosmetic", "backpack_skin", "Name a backpack skin", ids(C.backpack_skins));
  emit("cosmetic", "power_orb_skin", "Name a power orb skin", ids(C.power_orb_skins));
  const RUNE_FOR: Record<string, string> = { Bows: "bows", Boots: "boots", Chestplates: "chestplates", Weapons: "weapons", Helmet: "helmets", Axes: "axes" };
  for (const [applies, label] of Object.entries(RUNE_FOR))
    emit("rune", applies, `Name a rune for ${label}`, C.runes.filter((r: any) => r.applies_to === applies).map((r: any) => idx.runeByName.get(normalize(r.name))));
  emit("rune", "all", "Name a rune", C.runes.map((r: any) => idx.runeByName.get(normalize(r.name))));

  return { prompts, skipped };
}

/**
 * What each SkyBlock mob type means, from the "Description" column of the wiki's Mob Types page
 * (https://hypixelskyblock.minecraft.wiki/w/Mob_Types, CC BY-NC-SA 3.0), shortened. Never names an answer.
 */
const MOB_TYPE_HINTS: Record<string, string> = {
  Airborne: "mobs that can fly",
  Animal: "commonly found in The Farming Islands",
  Aquatic: "commonly found when fishing",
  Arcane: "commonly found in the Crimson Isle",
  Arthropod: "commonly found in the Spider's Den",
  Construct: "usually summoned by other enemies or players",
  Critter: "typically found in Galatea, defeated with Galatea tools",
  Cubic: "commonly found in the Deep Caverns",
  Elusive: "rare and not seen very often",
  Ender: "commonly found in The End",
  Frozen: "commonly found in Jerry's Workshop",
  Glacial: "commonly found in the Glacite Mineshafts",
  Humanoid: "commonly found in the Crystal Hollows",
  Infernal: "commonly found in the Crimson Isle",
  Magmatic: "commonly found in the Crimson Isle",
  Mythological: "commonly found during the Mythological Ritual",
  Pest: "commonly found in The Garden",
  Shielded: "killed by a number of hits instead of by Health",
  Skeletal: "commonly found in The Catacombs",
  Spooky: "commonly found during the Spooky Festival",
  Subterranean: "commonly found in the Dwarven Mines",
  Timid: "runs away when you approach",
  Undead: "commonly found in the Hub",
  Wither: "commonly found in The Catacombs",
  Woodland: "commonly found in Galatea, only hurt by an Axe or Huntaxe",
};
