/**
 * Alias table seed. The data has no slang list (the SkyHanni part of the zip only covers sea creatures),
 * so this is common SkyBlock community slang. Every target must be the name of an answer in the data;
 * the loader reports (and drops) any that don't resolve. Editable later in the admin page.
 */
import { normalize } from "../../src/lib/normalize";
import type { EntityIndex } from "./entities";

export const SLANG: Record<string, string> = {
  // weapons
  term: "Terminator",
  termi: "Terminator",
  hype: "Hyperion",
  hyp: "Hyperion",
  valk: "Valkyrie",
  astrea: "Astraea",
  aotv: "Aspect of the Void",
  aote: "Aspect of the End",
  aotd: "Aspect of the Dragons",
  aots: "Halberd of the Shredded",
  hots: "Halberd of the Shredded",
  aoj: "Aspect of the Jerry",
  gs: "Giant's Sword",
  giants: "Giant's Sword",
  juju: "Juju Shortbow",
  "juju bow": "Juju Shortbow",
  fot: "Flower of Truth",
  "livid": "Livid Dagger",
  ragna: "Ragnarock",
  "rag axe": "Ragnarock",
  "ragnarock axe": "Ragnarock",
  daed: "Daedalus Blade",
  "daed axe": "Daedalus Blade",
  "daedalus axe": "Daedalus Blade",
  vorpal: "Vorpal Katana",
  atomsplit: "Atomsplit Katana",
  voidwalker: "Voidwalker Katana",
  bonemerang: "Bonemerang",
  "bone boomerang": "Bonemerang",
  "midas sword": "Midas' Sword",
  "spirit scepter": "Spirit Sceptre",
  sceptre: "Spirit Sceptre",
  scepter: "Spirit Sceptre",
  "jerry gun": "Jerry-chine Gun",
  jcg: "Jerry-chine Gun",
  "ice spray": "Ice Spray Wand",
  "frozen scythe": "Frozen Scythe",
  emman: "Voidgloom Seraph",
  // armor sets
  sup: "Superior Dragon",
  "superior": "Superior Dragon",
  sa: "Shadow Assassin",
  necron: "Necron's",
  goldor: "Goldor's",
  storm: "Storm's",
  maxor: "Maxor's",
  fd: "Final Destination",
  tara: "Tarantula",
  // pets
  gdrag: "Golden Dragon",
  "golden drag": "Golden Dragon",
  edrag: "Ender Dragon",
  "ender drag": "Ender Dragon",
  jelly: "Jellyfish",
  // slayer bosses
  rev: "Revenant Horror",
  revenant: "Revenant Horror",
  sven: "Sven Packmaster",
  "tara boss": "Tarantula Broodfather",
  broodfather: "Tarantula Broodfather",
  voidgloom: "Voidgloom Seraph",
  eman: "Voidgloom Seraph",
  "blaze slayer": "Inferno Demonlord",
  demonlord: "Inferno Demonlord",
  "vampire slayer": "Riftstalker Bloodfiend",
  bloodfiend: "Riftstalker Bloodfiend",
};

export interface AliasRow {
  term: string;
  target: string;
  source: "seed" | "auto";
}

export function buildAliases(idx: EntityIndex, usedIds: Set<string>): { aliases: AliasRow[]; unresolved: string[] } {
  const names = new Map<string, string>(); // normalised → display name
  for (const e of idx.all.values()) if (e.norm && !names.has(e.norm)) names.set(e.norm, e.name);

  const out = new Map<string, AliasRow>();
  const unresolved: string[] = [];
  for (const [term, target] of Object.entries(SLANG)) {
    const t = normalize(target);
    if (!names.has(t)) {
      unresolved.push(`${term} → ${target}`);
      continue;
    }
    out.set(normalize(term), { term: normalize(term), target: names.get(t)!, source: "seed" });
  }

  // auto acronyms for gear named "X of the Y" ("Aspect of the Void" → "aotv"), only when the acronym is unique,
  // isn't a real name, and the item is an answer somewhere (usedIds). Kept small on purpose.
  const GEAR = new Set(["weapon", "tool", "equipment", "accessory", "armor_set"]);
  const acr = new Map<string, Set<string>>();
  for (const e of idx.all.values()) {
    if (!GEAR.has(e.category ?? "") || !usedIds.has(e.id)) continue;
    if (!/ of /i.test(e.name)) continue;
    const words = e.name.split(/[\s-]+/).filter((w) => /^[A-Za-z]/.test(w));
    if (words.length < 3) continue;
    const a = words.map((w) => w[0].toLowerCase()).join("");
    if (!acr.has(a)) acr.set(a, new Set());
    acr.get(a)!.add(e.name);
  }
  for (const [a, set] of acr) {
    if (set.size !== 1 || names.has(a) || out.has(a) || a.length < 3) continue;
    const [target] = [...set];
    out.set(a, { term: a, target, source: "auto" });
  }
  return { aliases: [...out.values()], unresolved };
}
