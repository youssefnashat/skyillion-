import { test } from "node:test";
import assert from "node:assert/strict";
import { levenshtein, matchAnswer, wrongPromptMessage, type Candidate, type KnownName } from "../src/lib/match";
import { scoreAll, formatPct } from "../src/lib/scoring";
import { buildContent } from "../scripts/build-content";
import { normalize } from "../src/lib/normalize";

const c = buildContent();
const aliases = new Map(c.aliases.map((a) => [a.term, a.target]));
const known: KnownName[] = c.names.map((n) => ({ name: n.name, norm: n.norm, kind: n.kind, type: n.type, rarity: n.rarity }));
const cands = (text: string): Candidate[] => {
  const p = c.prompts.find((x) => x.text === text);
  assert.ok(p, text);
  return p.answers.map((a) => {
    const e = c.idx.all.get(a.id)!;
    return { id: e.id, name: e.name, norm: e.norm, kind: e.kind };
  });
};
const m = (input: string, prompt: string) => matchAnswer(input, cands(prompt), aliases, known);

test("levenshtein", () => {
  assert.equal(levenshtein("hyperon", "hyperion"), 1);
  assert.equal(levenshtein("kitten", "sitting"), 3);
  assert.equal(levenshtein("abc", "abcdef", 1), 2); // early exit returns limit+1
});

test("exact, case and punctuation", () => {
  const r = m("giants SWORD", "Name a Legendary dungeon weapon");
  assert.equal(r.kind, "correct");
  assert.equal(r.kind === "correct" && r.name, "Giant's Sword");
});

test("slang alias resolves and is reported", () => {
  const r = m("hype", "Name a Legendary dungeon weapon");
  assert.equal(r.kind, "correct");
  if (r.kind === "correct") {
    assert.equal(r.name, "Hyperion");
    assert.equal(r.corrected?.via, "alias");
  }
});

test("typo within edit budget is autocorrected", () => {
  const r = m("hyperon", "Name a Legendary dungeon weapon");
  assert.equal(r.kind, "correct");
  if (r.kind === "correct") assert.deepEqual(r.corrected, { from: "hyperon", to: "Hyperion", via: "typo" });
});

test("short inputs need an exact match (0 edits for ≤4 letters)", () => {
  assert.notEqual(m("bal", "Name a mob found in the Crystal Hollows").kind, "unknown"); // exact Bal
  assert.equal(m("bax", "Name a mob found in the Crystal Hollows").kind !== "correct", true);
});

test("real thing, wrong prompt", () => {
  const r = m("Hyperion", "Name a bow");
  assert.equal(r.kind, "wrong_prompt");
  if (r.kind === "wrong_prompt") assert.equal(wrongPromptMessage("Name a bow", r.known.name), "Hyperion isn't a bow.");
});

test("valid answers for the prompt win over other things with the same name", () => {
  // "livid" is a boss and an alias for Livid Dagger; in a dungeon-weapon prompt it must mean the dagger
  const r = m("livid", "Name a Legendary dungeon weapon");
  if (cands("Name a Legendary dungeon weapon").some((a) => a.name === "Livid Dagger")) {
    assert.equal(r.kind, "correct");
    assert.equal(r.kind === "correct" && r.name, "Livid Dagger");
  }
});

test("trailing pet / armor ignored", () => {
  assert.equal(m("golden dragon pet", "Name a pet that comes in Legendary rarity").kind, "correct");
  assert.equal(m("superior dragon armor", "Name a Legendary armor set").kind, "correct");
});

test("gibberish is unknown, empty is empty", () => {
  assert.equal(m("qwertyuiopzzz", "Name a bow").kind, "unknown");
  assert.equal(m("   ", "Name a bow").kind, "empty");
});

test("scoring tiers from ratio", () => {
  // 10 answers, total 100 picks: even share = 10
  const counts = [
    { id: "a", seed: 30, real: 0 }, // ratio 3 → COMMON
    { id: "b", seed: 12, real: 0 }, // 1.2 → UNCOMMON
    { id: "c", seed: 6, real: 0 }, // 0.6 → RARE
    { id: "d", seed: 3, real: 0 }, // 0.3 → EPIC
    { id: "e", seed: 1.5, real: 0 }, // 0.15 → LEGENDARY
    { id: "f", seed: 0.5, real: 0 }, // 0.05 → MYTHIC
    { id: "g", seed: 20, real: 0 },
    { id: "h", seed: 20, real: 0 },
    { id: "i", seed: 3.5, real: 0 },
    { id: "j", seed: 3.5, real: 0 },
  ];
  const s = scoreAll(counts);
  assert.deepEqual(["a", "b", "c", "d", "e", "f"].map((id) => s.get(id)!.tier), ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"]);
  assert.equal(s.get("f")!.points, 100);
  assert.equal(formatPct(s.get("a")!.pct), "30%");
});

test("normalize is shared: content norms match runtime normalize", () => {
  for (const e of [...c.idx.all.values()].slice(0, 500)) assert.equal(e.norm, normalize(e.name));
});

test("part of a name is enough when it points at one answer", () => {
  const helmet = m("shadow assassin", "Name a helmet");
  assert.equal(helmet.kind === "correct" && helmet.name, "Shadow Assassin Helmet");
  assert.equal(helmet.kind === "correct" && helmet.corrected?.via, "partial");
  const skin = m("safari", "Name a skin for the Elephant pet");
  assert.equal(skin.kind === "correct" && skin.name, "Safari Elephant Skin");
  const aotd = m("aspect of the dragons", "Name a Legendary sword");
  assert.equal(aotd.kind === "correct" && aotd.name, "Aspect of the Dragons");
});

test("part of a name with a typo", () => {
  const r = m("shadow asasin", "Name a helmet");
  assert.equal(r.kind === "correct" && r.name, "Shadow Assassin Helmet");
  const r2 = m("safarri", "Name a skin for the Elephant pet");
  assert.equal(r2.kind === "correct" && r2.name, "Safari Elephant Skin");
});

test("a part that fits several answers asks for more", () => {
  assert.equal(m("shadow", "Name a helmet").kind, "ambiguous");
  // words every answer shares don't count as a guess
  assert.notEqual(m("elephant", "Name a skin for the Elephant pet").kind, "correct");
  assert.notEqual(m("skin", "Name a skin for the Elephant pet").kind, "correct");
  assert.notEqual(m("helmet", "Name a helmet").kind, "correct");
});

test("a full name for the wrong prompt still says so", () => {
  assert.equal(m("hyperion", "Name a helmet").kind, "wrong_prompt");
});

test("a name shared by a pet and a mob is read as the mob on a mob prompt", () => {
  const r = m("skeleton", "Name a Pest mob");
  assert.equal(r.kind, "wrong_prompt");
  assert.equal(r.kind === "wrong_prompt" && r.known.kind, "mob");
});

test("skeleton on the Undead prompt fills in Undead Skeleton (mobs can have several types)", () => {
  const r = m("skeleton", "Name an Undead mob");
  assert.equal(r.kind === "correct" && r.name, "Undead Skeleton");
});

test("autocorrect is generous with this prompt's answers", () => {
  // two slips in a 7-letter word
  const r = m("hpyerin", "Name a Legendary weapon");
  assert.equal(r.kind === "correct" && r.name, "Hyperion");
  // the start of a name is enough when it points at one answer
  const p = m("terminat", "Name a Legendary weapon");
  assert.equal(p.kind === "correct" && p.name, "Terminator");
  const n = m("necrons blade", "Name a Legendary weapon");
  assert.equal(n.kind === "correct" && n.name, "Necron's Blade (Unrefined)");
});
