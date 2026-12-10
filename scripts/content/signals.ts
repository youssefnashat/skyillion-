/**
 * Cold-start signals.
 *  - mentions: how many times an answer's name appears in OTHER entries' text (lore, descriptions,
 *    perks, ability text, pet-skin targets) plus how many mob drop tables list it.
 *    A rough proxy for "how well known is this thing".
 *  - weight: combines rarity, fame, progression, endgame and kind (see COLD_START in src/config/game.ts).
 */
import { COLD_START } from "../../src/config/game";
import { normalize } from "../../src/lib/normalize";
import type { Entity, EntityIndex, RawData } from "./entities";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Collect every free-text field in the data, each tagged with the name of the entry it belongs to. */
function corpus(d: RawData): { owner: string; text: string }[] {
  const out: { owner: string; text: string }[] = [];
  const push = (owner: string, ...texts: (string | null | undefined)[]) => {
    for (const t of texts) if (t) out.push({ owner: normalize(owner), text: t });
  };
  for (const it of d.items) {
    push(it.name, it.lore);
    for (const a of it.abilities ?? []) push(it.name, a.description);
  }
  for (const m of d.mobs) push(m.name, m.description);
  for (const n of d.npcs) push(n.name, n.lore);
  for (const p of d.pets) for (const k of p.perks_at_max_rarity ?? []) push(p.name, k.description);
  for (const m of d.mayors) for (const k of m.perks ?? []) push(m.name, k.description);
  for (const [k, v] of Object.entries(d.cosmetics)) {
    if (!Array.isArray(v) || k === "fire_sale_items") continue;
    for (const c of v as any[]) push(c.name, c.description, c.pet ? `${c.pet}` : null, c.applies_to);
  }
  return out;
}

export function computeMentions(d: RawData, idx: EntityIndex): void {
  // names keyed by first word for a fast scan
  const byFirst = new Map<string, string[][]>();
  const nameToEntities = new Map<string, Entity[]>();
  // an NPC named like a pet, mayor or item (the Rift NPC "Jerry" vs the Jerry pet and mayor) doesn't
  // collect that thing's mentions
  const notNpc = new Set([...idx.all.values()].filter((e) => e.kind !== "npc").map((e) => e.norm));
  for (const e of idx.all.values()) {
    if (!e.norm || e.norm.length < 3) continue;
    if (e.kind === "npc" && notNpc.has(e.norm)) continue;
    // a Rift copy (NPC:JERRY_RIFT) shares its name with the famous original; mentions of "Jerry" are
    // about the original, so the copy gets none (its wiki-link count comes from its own "(Rift)" page)
    if (e.id.endsWith("_RIFT")) continue;
    const words = e.norm.split(" ");
    if (words.length > 8) continue;
    if (!nameToEntities.has(e.norm)) {
      nameToEntities.set(e.norm, []);
      const list = byFirst.get(words[0]) ?? [];
      list.push(words);
      byFirst.set(words[0], list);
    }
    nameToEntities.get(e.norm)!.push(e);
  }
  const counts = new Map<string, number>();
  for (const { owner, text } of corpus(d)) {
    const w = normalize(text).split(" ");
    for (let i = 0; i < w.length; i++) {
      const cands = byFirst.get(w[i]);
      if (!cands) continue;
      for (const c of cands) {
        let ok = true;
        for (let k = 1; k < c.length; k++)
          if (w[i + k] !== c[k]) {
            ok = false;
            break;
          }
        if (!ok) continue;
        const name = c.join(" ");
        if (name === owner) continue; // don't count an entry mentioning itself
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  for (const [name, n] of counts) for (const e of nameToEntities.get(name)!) e.signals.mentions += n;

  // drop-table references count as mentions too
  for (const m of d.mobs)
    for (const v of m.variants ?? [])
      for (const dr of v.drops ?? []) {
        const id = resolveDropId(String(dr.item), idx);
        if (id) idx.all.get(id)!.signals.mentions += 1;
      }
}

/** "FLAWED_AMETHYST_GEM:8" → item entity; "TARANTULA;4" → pet entity. */
export function resolveDropId(raw: string, idx: EntityIndex): string | null {
  const id = raw.split(":")[0];
  const item = idx.all.get(id);
  if (item?.name === "Enchanted Book") return null; // enchant books (SMITE;6…) all share one generic name
  if (item && / Rune [IVX]+$/.test(item.name)) {
    // "◆ Pestilence Rune I" item → the "Pestilence Rune" answer
    const r = idx.runeByName.get(normalize(item.name.replace(/ [IVX]+$/, "")));
    if (r) return r;
  }
  if (idx.byItemId.has(id)) return id;
  const pet = id.split(";")[0];
  if (id.includes(";") && idx.petById.has(pet)) return idx.petById.get(pet)!;
  return null;
}

export function weightOf(e: Entity): number {
  const c = COLD_START;
  const rarity = e.rarity ? (c.rarityWeight[e.rarity] ?? 1) : 1;
  const fame =
    1 +
    c.mentionFactor * Math.log2(1 + e.signals.mentions) +
    c.wikiFactor * Math.log2(1 + (e.signals.wiki ?? 0)) +
    c.auctionFactor * Math.log2(1 + (e.signals.auctions ?? 0));
  const prog = 1 + c.earlyGameBonus * (1 - e.signals.progression);
  const end = e.signals.endgame ? c.endgameBonus : 1;
  const kind = e.signals.kindKey ? (c.kindWeight[e.signals.kindKey] ?? 1) : 1;
  return rarity * fame * prog * end * kind;
}

/** Rank answers by weight, then give seed picks along an exponential curve (see COLD_START). */
export function seedPicks(answers: Entity[]): Map<string, number> {
  const { seedPicksPerAnswer, skew } = COLD_START;
  const ranked = answers
    .map((e) => ({ e, w: weightOf(e) }))
    .sort((a, b) => b.w - a.w || a.e.name.localeCompare(b.e.name));
  const n = ranked.length;
  const A = skew / (1 - Math.exp(-skew)); // mean of A·e^(−skew·q) over q∈[0,1] is 1
  const curve = (i: number) => seedPicksPerAnswer * A * Math.exp((-skew * (i + 0.5)) / n);
  const out = new Map<string, number>();
  // answers with the same weight share the average of their rank range, so ties aren't broken alphabetically
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && Math.abs(ranked[j + 1].w - ranked[i].w) < 1e-9) j++;
    let sum = 0;
    for (let k = i; k <= j; k++) sum += curve(k);
    const avg = +(sum / (j - i + 1)).toFixed(4);
    for (let k = i; k <= j; k++) out.set(ranked[k].e.id, avg);
    i = j + 1;
  }
  return out;
}
