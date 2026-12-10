/**
 * Turns the raw files in /data into "entities": every possible answer
 * (items, armor sets, pets, mobs, NPCs, mayors, mayor perks, runes, cosmetics).
 */
import type { McIconSpec } from "../../src/lib/types";
import fs from "node:fs";
import path from "node:path";
import { normalize } from "../../src/lib/normalize";

export type EntityKind =
  | "item"
  | "armor_set"
  | "pet"
  | "mob"
  | "npc"
  | "mayor"
  | "mayor_perk"
  | "rune";

/** Filled from data/icons.json in build-content (npm run icons). */
export type Icon = McIconSpec;

export interface Entity {
  id: string;
  kind: EntityKind;
  name: string;
  norm: string;
  rarity: string | null;
  category: string | null;
  type: string | null;
  dungeon: boolean;
  fireSale: boolean;
  legacy: boolean;
  icon: Icon | null;
  wiki: string | null;
  /** Short lines for the in-game style tooltip. */
  tooltip: string[];
  /** Cold-start signals (see COLD_START in src/config/game.ts). */
  signals: {
    mentions: number;
    progression: number;
    endgame: boolean;
    kindKey: string | null;
    /** From data/popularity.json (npm run popularity): wiki articles linking here, live auction listings. */
    wiki?: number;
    auctions?: number;
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

export interface RawData {
  items: Raw[];
  weapons: Raw[];
  armorPieces: Raw[];
  armorSets: Raw[];
  accessories: Raw[];
  equipment: Raw[];
  tools: Raw[];
  pets: Raw[];
  npcs: Raw[];
  mobs: Raw[];
  bestiary: Record<string, { island: string; mobs: string[] }>;
  seaCreatures: Raw[];
  mayors: Raw[];
  cosmetics: Raw;
  /** Mob name → SkyBlock mob types, from the wiki (npm run mobtypes). Optional. */
  mobTypesWiki: Record<string, string[]>;
}

export function readData(dir: string): RawData {
  const j = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  return {
    items: j("items_all_current.json"),
    weapons: j("weapons.json"),
    armorPieces: j("armor_pieces.json"),
    armorSets: j("armor_sets.json"),
    accessories: j("accessories.json"),
    equipment: j("equipment.json"),
    tools: j("tools.json"),
    pets: j("pets.json"),
    npcs: j("npcs.json"),
    mobs: j("mobs.json"),
    bestiary: j("mobs_by_island_bestiary.json"),
    seaCreatures: j("sea_creatures.json"),
    mayors: j("mayors.json"),
    cosmetics: j("cosmetics.json"),
    mobTypesWiki: fs.existsSync(path.join(dir, "mob_types_wiki.json")) ? j("mob_types_wiki.json").mobs : {},
  };
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7 };
const KUUDRA_TIER: Record<string, number> = { Basic: 0.5, Hot: 0.6, Burning: 0.75, Fiery: 0.9, Infernal: 1 };

/** 0..1 "how late in the game" from requirement strings, plus whether it's a famous endgame item. */
export function progressionOf(reqs: string[]): { p: number; endgame: boolean } {
  let p = 0;
  let endgame = false;
  for (const r of reqs) {
    let m: RegExpMatchArray | null;
    if ((m = r.match(/Requires (Combat|Mining|Farming|Fishing|Foraging|Enchanting|Alchemy|Taming|Hunting) Skill (\d+)/)))
      p = Math.max(p, +m[2] / 60);
    else if ((m = r.match(/Requires Catacombs Skill (\d+)/))) p = Math.max(p, +m[1] / 50);
    else if ((m = r.match(/Master Mode/))) {
      p = 1;
      endgame = true;
    } else if ((m = r.match(/Floor (I|II|III|IV|V|VI|VII) Completion/))) {
      const f = ROMAN[m[1]];
      p = Math.max(p, f / 7);
      if (f >= 6) endgame = true;
    } else if ((m = r.match(/(Zombie|Wolf|Spider|Enderman|Blaze|Vampire) Slayer (\d+)/))) {
      p = Math.max(p, +m[2] / 9);
      if (+m[2] >= 5) endgame = true;
    } else if ((m = r.match(/Heart of the Mountain Tier (\d+)/))) p = Math.max(p, +m[1] / 10);
    else if ((m = r.match(/Kuudra (\w+) Tier/))) {
      const t = KUUDRA_TIER[m[1]] ?? 0.5;
      p = Math.max(p, t);
      if (t >= 0.75) endgame = true;
    } else if ((m = r.match(/Garden Level (\d+)/))) p = Math.max(p, +m[1] / 15);
  }
  return { p: Math.min(1, p), endgame };
}

/** Base name of a tiered mob: "Revenant Horror IV" → "Revenant Horror". */
export function mobBase(name: string): string {
  return name.replace(/ \([^)]*\)$/, "").replace(/ (I|II|III|IV|V)$/, "");
}

export function slug(s: string): string {
  return normalize(s).replace(/ /g, "_").toUpperCase();
}

/** Short tooltip lines from lore: drop empty lines and the final rarity line, keep the first few. */
function loreLines(lore: string | undefined, max = 4): string[] {
  if (!lore) return [];
  const lines = lore.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length && /^(VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|ULTIMATE)\b/.test(lines[lines.length - 1]))
    lines.pop();
  return lines.slice(0, max);
}

export interface EntityIndex {
  all: Map<string, Entity>;
  /** item id → entity id (items, cosmetics) */
  byItemId: Map<string, string>;
  /** mob base name → entity id */
  mobByName: Map<string, string>;
  petById: Map<string, string>;
  petByName: Map<string, string>;
  setById: Map<string, string>;
  runeByName: Map<string, string>;
  npcById: Map<string, string>;
  mayorById: Map<string, string>;
  perksByMayor: Map<string, string[]>;
}

export function buildEntities(d: RawData): EntityIndex {
  const all = new Map<string, Entity>();
  const idx: EntityIndex = {
    all,
    byItemId: new Map(),
    mobByName: new Map(),
    petById: new Map(),
    petByName: new Map(),
    setById: new Map(),
    runeByName: new Map(),
    npcById: new Map(),
    mayorById: new Map(),
    perksByMayor: new Map(),
  };
  const add = (e: Omit<Entity, "norm" | "signals"> & { signals?: Partial<Entity["signals"]> }) => {
    const ent: Entity = {
      ...e,
      norm: normalize(e.name),
      signals: { mentions: 0, progression: 0, endgame: false, kindKey: null, ...(e.signals ?? {}) },
    };
    all.set(ent.id, ent);
    return ent;
  };

  // --- cosmetic flags (fire sale / legacy) by item id
  const cosFlags = new Map<string, { fireSale: boolean; legacy: boolean }>();
  for (const [k, v] of Object.entries(d.cosmetics)) {
    if (!Array.isArray(v) || k === "fire_sale_items" || k === "runes") continue;
    for (const c of v as Raw[])
      if (c.id) cosFlags.set(c.id, { fireSale: !!c.fire_sale, legacy: !!c.legacy_or_removed });
  }

  // --- items (everything current, incl. cosmetics)
  for (const it of d.items) {
    if (it.excluded) continue;
    const { p, endgame } = progressionOf(it.requirements ?? []);
    const f = cosFlags.get(it.id);
    add({
      id: it.id,
      kind: "item",
      name: it.name,
      rarity: it.rarity ?? null,
      category: it.category ?? null,
      type: it.type ?? null,
      dungeon: !!it.dungeon,
      fireSale: f?.fireSale ?? false,
      legacy: f?.legacy ?? false,
      icon: null,
      wiki: it.wiki ?? null,
      tooltip: loreLines(it.lore),
      signals: { progression: p, endgame },
    });
    idx.byItemId.set(it.id, it.id);
  }

  // --- armor sets (full sets only: is_full_set filters out one-piece cosmetic hats)
  const pieceById = new Map<string, Raw>(d.armorPieces.map((a: Raw) => [a.id, a]));
  for (const s of d.armorSets) {
    if (!s.is_full_set) continue;
    const pieces = (s.pieces as string[]).map((id) => pieceById.get(id)).filter(Boolean);
    const reqs = pieces.flatMap((pc: Raw) => pc.requirements ?? []);
    const { p, endgame } = progressionOf(reqs);
    const rar: string[] = s.rarities ?? [];
    const firstPiece = pieces.find((pc: Raw) => /HELMET/.test(pc.type)) ?? pieces[0];
    const e = add({
      id: `SET:${s.set_id}`,
      kind: "armor_set",
      name: s.name,
      rarity: rar[rar.length - 1] ?? null,
      category: "armor_set",
      type: "ARMOR SET",
      dungeon: !!s.dungeon,
      fireSale: false,
      legacy: false,
      icon: null,
      wiki: firstPiece?.wiki ?? null,
      tooltip: s.set_bonus ? [`${s.set_bonus.kind}: ${s.set_bonus.name}`, s.set_bonus.description].filter(Boolean) : [],
      signals: { progression: p, endgame },
    });
    idx.setById.set(s.set_id, e.id);
  }

  // --- pets
  for (const pt of d.pets) {
    if (pt.excluded) continue;
    const rar: string[] = (pt.rarities ?? []).filter((r: string) => /^[A-Z]/.test(r));
    const e = add({
      id: `PET:${pt.id}`,
      kind: "pet",
      name: pt.name,
      rarity: rar[rar.length - 1] ?? null,
      category: "pet",
      type: "PET",
      dungeon: false,
      fireSale: false,
      legacy: false,
      icon: null,
      wiki: null,
      tooltip: (pt.perks_at_max_rarity ?? []).slice(0, 3).map((x: Raw) => x.name),
    });
    idx.petById.set(pt.id, e.id);
    idx.petByName.set(normalize(pt.name), e.id);
  }

  // --- mobs (tiered bosses like "Revenant Horror I..V" merged into one answer)
  const KIND_RANK: Record<string, number> = { boss: 4, miniboss: 3, "sea creature": 2, mob: 1, "event/garden creature": 0 };
  for (const m of d.mobs) {
    const base = mobBase(m.name);
    const key = normalize(base);
    const existing = idx.mobByName.get(key);
    if (existing) {
      const e = all.get(existing)!;
      if ((KIND_RANK[m.kind] ?? 0) > (KIND_RANK[e.signals.kindKey ?? ""] ?? 0)) e.signals.kindKey = m.kind;
      continue;
    }
    const e = add({
      id: `MOB:${slug(base)}`,
      kind: "mob",
      name: base,
      rarity: null,
      category: m.kind,
      type: (m.mob_types ?? "").trim() || null,
      dungeon: (m.islands ?? []).some((i: string) => i === "Dungeon" || i === "Catacombs"),
      fireSale: false,
      legacy: false,
      icon: null,
      wiki: null,
      tooltip: [m.description?.split(". ")[0]].filter(Boolean),
      signals: { kindKey: m.kind },
    });
    idx.mobByName.set(key, e.id);
  }
  // sea creature rarity from SkyHanni data
  for (const sc of d.seaCreatures) {
    const id = idx.mobByName.get(normalize(sc.name));
    if (id) all.get(id)!.rarity = sc.rarity;
  }
  // mob types from the wiki: a mob can have several (Undead Skeleton is Undead and Skeletal) and the
  // export sometimes lists only one, so take the union. Mobs only the wiki lists are added.
  const typesOf = (s: string | null) => (s ?? "").split(",").map((t) => t.trim()).filter((t) => t && t !== "None!" && !t.includes("("));
  for (const [wikiName, types] of Object.entries(d.mobTypesWiki)) {
    const base = mobBase(wikiName);
    const key = normalize(base);
    if (!key) continue;
    const id = idx.mobByName.get(key);
    if (id) {
      const e = all.get(id)!;
      e.type = [...new Set([...typesOf(e.type), ...types])].join(", ");
      continue;
    }
    const e = add({
      id: `MOB:${slug(base)}`,
      kind: "mob",
      name: base,
      rarity: null,
      category: "mob",
      type: types.join(", "),
      dungeon: false,
      fireSale: false,
      legacy: false,
      icon: null,
      wiki: null,
      tooltip: [`Mob types: ${types.join(", ")}`],
      signals: { kindKey: "mob" },
    });
    idx.mobByName.set(key, e.id);
  }

  // --- NPCs (names can repeat across islands: one answer per name)
  // The Rift has its own copies of some NPCs (Jerry, Kat, Taylor…; the wiki has "Jerry (Rift)" pages).
  // Those stay separate answers with the same name, so the Hub Jerry's fame doesn't rank the Rift one.
  const outsideRift = new Set(d.npcs.filter((n) => n.island_id !== "rift").map((n) => normalize(mobBase(String(n.name)))));
  const npcByName = new Map<string, string>();
  for (const n of d.npcs) {
    // "Alabaster (Rift NPC)" → "Alabaster"; "Madame Eleanor Q. Goldsworth IX" → one "Madame Eleanor Q. Goldsworth"
    const name = mobBase(String(n.name));
    const riftCopy = n.island_id === "rift" && outsideRift.has(normalize(name));
    const key = normalize(name) + (riftCopy ? "|rift" : "");
    let id = npcByName.get(key);
    if (!id) {
      id = `NPC:${slug(name)}${riftCopy ? "_RIFT" : ""}`;
      add({
        id,
        kind: "npc",
        name,
        rarity: null,
        category: "npc",
        type: "NPC",
        dungeon: false,
        fireSale: false,
        legacy: false,
        icon: null,
        wiki: n.wiki ?? null,
        tooltip: [n.island ? `Found in: ${n.island}` : ""].filter(Boolean),
      });
      npcByName.set(key, id);
    }
    idx.npcById.set(n.id, id);
  }

  // --- mayors and their perks (historical mayors and the Hoppity "Mayor" rabbit are excluded)
  for (const m of d.mayors) {
    const status: string = m.status ?? "";
    if (/Historical|Hoppity/i.test(status)) continue;
    const e = add({
      id: `MAYOR:${slug(m.name)}`,
      kind: "mayor",
      name: m.name,
      rarity: null,
      category: "mayor",
      type: m.special ? "SPECIAL MAYOR" : "MAYOR",
      dungeon: false,
      fireSale: false,
      legacy: false,
      icon: null,
      wiki: m.wiki ?? null,
      tooltip: (m.perks ?? []).map((p: Raw) => p.name),
      signals: { kindKey: /special/i.test(status) ? "special" : "regular candidate" },
    });
    idx.mayorById.set(m.id, e.id);
    const perkIds: string[] = [];
    for (const p of m.perks ?? []) {
      // labels on special mayors, not perks: "This is a SPECIAL candidate!", "Special Candidate", "Currently on trial for:"
      if (/^This is a|^Special Candidate$|:$/i.test(p.name)) continue;
      const pe = add({
        id: `PERK:${slug(m.name)}:${slug(p.name)}`,
        kind: "mayor_perk",
        name: p.name,
        rarity: null,
        category: "mayor_perk",
        type: `${m.name.toUpperCase()} PERK`,
        dungeon: false,
        fireSale: false,
        legacy: false,
        icon: null,
        wiki: m.wiki ?? null,
        tooltip: [`Mayor: ${m.name}`, p.description].filter(Boolean),
        signals: { kindKey: e.signals.kindKey },
      });
      perkIds.push(pe.id);
    }
    idx.perksByMayor.set(e.id, perkIds);
  }

  // --- runes (one answer per rune, levels merged)
  for (const r of d.cosmetics.runes ?? []) {
    const lv: Raw[] = r.levels ?? [];
    const top = lv[lv.length - 1];
    const e = add({
      id: `RUNE:${slug(r.name)}`,
      kind: "rune",
      name: r.name,
      rarity: top?.rarity ?? null,
      category: "rune",
      type: `RUNE (${r.applies_to})`,
      dungeon: false,
      fireSale: !!r.fire_sale,
      legacy: !!r.legacy_or_removed,
      icon: null,
      wiki: r.wiki ?? null,
      tooltip: [`Applies to: ${r.applies_to}`],
    });
    idx.runeByName.set(normalize(r.name), e.id);
  }

  return idx;
}
