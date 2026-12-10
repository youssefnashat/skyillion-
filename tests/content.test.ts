import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/lib/normalize";
import { TIERS, GAME } from "../src/config/game";
import { buildContent } from "../scripts/build-content";
import { weightOf } from "../scripts/content/signals";

test("normalize: case, apostrophes, punctuation, 'the', trailing pet/armor", () => {
  assert.equal(normalize("Giant's Sword"), "giants sword");
  assert.equal(normalize("  The Alchemist's Staff "), "alchemists staff");
  assert.equal(normalize("Aspect of the Void"), "aspect of void");
  assert.equal(normalize("Golden Dragon Pet"), "golden dragon");
  assert.equal(normalize("Superior Dragon Armor"), "superior dragon");
  assert.equal(normalize("superior dragon armour"), "superior dragon");
  assert.equal(normalize("Jerry-chine Gun"), "jerry chine gun");
  assert.equal(normalize("Lighter Blue™ Abicase"), "lighter blue abicase");
  assert.equal(normalize("Khazad-dûm"), "khazad dum");
});

const c = buildContent();

test("every prompt meets the minimum answer count and has unique answer names", () => {
  for (const p of c.prompts) {
    assert.ok(p.answers.length >= GAME.minAnswersPerPrompt, p.text);
    const norms = p.answers.map((a) => c.idx.all.get(a.id)!.norm);
    assert.equal(new Set(norms).size, norms.length, `duplicate names in ${p.text}`);
  }
});

test("legacy items only appear in legacy / fire sale prompts", () => {
  for (const p of c.prompts) {
    if (/legacy|Fire Sale/i.test(p.text)) continue;
    for (const a of p.answers) assert.ok(!c.idx.all.get(a.id)!.legacy, `${a.id} in ${p.text}`);
  }
});

test("seed picks: well-separated prompts get the full tier spread; ties share equal seeds", () => {
  const tierOf = (ratio: number) => TIERS.find((t) => ratio >= t.minRatio)!.id;
  const counts: Record<string, number> = {};
  let full = 0;
  for (const p of c.prompts) {
    const total = p.answers.reduce((s, a) => s + a.seed, 0);
    const tiers = new Set(p.answers.map((a) => tierOf((a.seed / total) * p.answers.length)));
    for (const t of tiers) counts[t] = (counts[t] ?? 0) + 1;
    if (tiers.has("COMMON") && tiers.has("MYTHIC")) full++;
    // equal weight → equal seed (no alphabetical tie-breaking)
    const byWeight = new Map<number, Set<number>>();
    for (const a of p.answers) {
      const w = +weightOf(c.idx.all.get(a.id)!).toFixed(9);
      if (!byWeight.has(w)) byWeight.set(w, new Set());
      byWeight.get(w)!.add(a.seed);
    }
    for (const seeds of byWeight.values()) assert.equal(seeds.size, 1, `tie not shared in ${p.text}`);
  }
  assert.ok(full / c.prompts.length > 0.7, `only ${full}/${c.prompts.length} prompts have Common..Mythic`);
});

test("all seeded slang resolves to a real answer name", () => {
  assert.deepEqual(c.unresolved, []);
});

test("example prompts from the brief exist", () => {
  const texts = new Set(c.prompts.map((p) => p.text));
  for (const t of [
    "Name a Legendary dungeon weapon",
    "Name a pet with the Mining skill",
    "Name a mob found in the Crystal Hollows",
    "Name a Fire Sale pet skin",
    "Name an NPC in the Dwarven Mines",
    "Name a SkyBlock mayor",
    "Name a rune for bows",
  ])
    assert.ok(texts.has(t), t);
});
