/**
 * Answer matching / autocorrect. Pure, no I/O.
 * Order (answers valid for the current prompt always win):
 *   1. exact name for this prompt          2. slang alias → answer for this prompt
 *   3. a typo, a word run or the start of exactly one answer's name ("safari" → Safari Elephant Skin,
 *      "terminat" → Terminator); if several answers fit equally well, "ambiguous"
 *   4. a real SkyBlock thing, but wrong for this prompt (exact, alias, then typo)
 *   5. unknown
 */
import { MATCHING } from "@/config/game";
import { normalize } from "./normalize";

export interface Candidate {
  id: string;
  name: string;
  norm: string;
  /** item, pet, mob… Used to read a shared name ("Skeleton": pet or mob) as the prompt's kind. */
  kind?: string;
}

export interface KnownName {
  name: string;
  norm: string;
  kind: string;
  type: string | null;
  rarity: string | null;
}

export type MatchResult =
  | { kind: "correct"; id: string; name: string; corrected?: Correction }
  | { kind: "wrong_prompt"; known: KnownName; corrected?: Correction }
  | { kind: "ambiguous" }
  | { kind: "unknown" }
  | { kind: "empty" };

export interface Correction {
  from: string;
  to: string;
  via: "alias" | "typo" | "partial";
}

export function maxEdits(len: number): number {
  return MATCHING.maxEdits.find((m) => len <= m.maxLen)!.edits;
}

/**
 * Edit distance where a swap of two neighbouring letters ("hpyerion") counts as one edit
 * (optimal string alignment), with an early exit once it must exceed `limit`.
 */
export function levenshtein(a: string, b: string, limit = Infinity): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

const squash = (s: string) => s.replace(/ /g, "");

/** Edits allowed against this prompt's own answers: more generous than for everything else. */
export function answerEdits(len: number): number {
  return MATCHING.answerEdits.find((m) => len <= m.maxLen)!.edits;
}

/** Closest name in a list within the strict budget (used for "real thing, wrong prompt"). */
function closest<T extends { norm: string }>(n: string, list: T[]): T | null {
  const limit = maxEdits(squash(n).length);
  if (limit === 0) return null;
  let best: T | null = null;
  let bestD = limit + 1;
  const sn = squash(n);
  for (const c of list) {
    const d = levenshtein(sn, squash(c.norm), limit);
    if (d < bestD) {
      best = c;
      bestD = d;
      if (d === 1) break;
    }
  }
  return bestD <= limit ? best : null;
}

/** Words that only say what kind of thing it is; typing just these never picks an answer. */
const GENERIC = new Set(
  "helmet chestplate leggings boots skin sword bow pet armor hat cap mask ring talisman artifact relic dye rune of a an and in on set".split(" "),
);

type Via = Correction["via"];

/**
 * Scores every answer for this prompt against the input (lower is better) and returns the best:
 *   0.25  the input is a run of whole words in the name ("skeleton" in "Undead Skeleton")
 *   0.5   the input is the start of the name or of a word run ("terminat" → Terminator)
 *   d     the whole name with d typos (budget: MATCHING.answerEdits)
 *   d+0.5 a word run with d typos ("shadow asasin" → Shadow Assassin Helmet)
 * A run must include a word that tells answers apart (not generic, not shared by most answers).
 * strict: the input is itself the exact name of something real, so only exact word runs count
 * ("Felix" isn't turned into Helix Helmet, "Peon" isn't turned into Peony Necklace).
 */
function searchAnswers(n: string, answers: Candidate[], strict: boolean): { hits: Candidate[]; via: Via } {
  const sn = squash(n);
  const budget = strict ? 0 : answerEdits(sn.length);
  const tokens = answers.map((a) => a.norm.split(" "));
  const share = new Map<string, number>();
  for (const t of tokens) for (const w of new Set(t)) share.set(w, (share.get(w) ?? 0) + 1);
  const common = (w: string) => GENERIC.has(w) || w.length < 3 || (answers.length >= 4 && share.get(w)! / answers.length > 0.5);
  const partOk = sn.length >= MATCHING.minPartialLength;

  let best = Infinity;
  let hits: Candidate[] = [];
  let via: Via = "typo";
  answers.forEach((a, k) => {
    const t = tokens[k];
    let cost = Infinity;
    let how: Via = "typo";
    const take = (c: number, v: Via) => {
      if (c < cost) {
        cost = c;
        how = v;
      }
    };
    if (budget > 0) {
      const d = levenshtein(sn, squash(a.norm), budget);
      if (d <= budget) take(d, "typo");
    }
    if (partOk)
      for (let i = 0; i < t.length; i++)
        for (let j = i; j < t.length; j++) {
          const run = t.slice(i, j + 1);
          if (run.every(common)) continue;
          const w = run.join("");
          const whole = run.length === t.length;
          if (!whole && w === sn) take(0.25, "partial");
          // (not when the input is itself a real name: "Melon Dicer Mk. II" must not become Mk. III)
          if (!strict && w.startsWith(sn) && w !== sn && sn.length >= w.length * MATCHING.minPrefixCover) take(0.5, "partial");
          if (!whole && budget > 0 && w.length <= sn.length + budget) {
            const d = levenshtein(sn, w, budget);
            if (d <= budget) take(d + 0.5, "partial");
          }
        }
    if (cost < best) {
      best = cost;
      hits = [a];
      via = how;
    } else if (cost === best && cost < Infinity) hits.push(a);
  });
  return { hits, via };
}

export function matchAnswer(
  input: string,
  answers: Candidate[],
  aliases: Map<string, string>, // normalised term → target display name
  known: KnownName[],
): MatchResult {
  const n = normalize(input);
  if (!n) return { kind: "empty" };
  const sn = squash(n);
  const byNorm = new Map<string, Candidate>();
  for (const a of answers) {
    byNorm.set(a.norm, a);
    if (!byNorm.has(squash(a.norm))) byNorm.set(squash(a.norm), a);
  }

  // 1. exact (also ignoring spaces: "giantssword")
  const exact = byNorm.get(n) ?? byNorm.get(sn);
  if (exact) return { kind: "correct", id: exact.id, name: exact.name };

  // 2. alias
  const aliasTarget = aliases.get(n) ?? aliases.get(sn);
  if (aliasTarget) {
    const t = normalize(aliasTarget);
    const hit = byNorm.get(t);
    const corrected: Correction = { from: input.trim(), to: aliasTarget, via: "alias" };
    if (hit) return { kind: "correct", id: hit.id, name: hit.name, corrected: { ...corrected, to: hit.name } };
  }

  // the kind this prompt is about (most of its answers), so "skeleton" on a mob prompt means the mob
  const kinds = new Map<string, number>();
  for (const a of answers) if (a.kind) kinds.set(a.kind, (kinds.get(a.kind) ?? 0) + 1);
  const promptKind = [...kinds].sort((x, y) => y[1] - x[1])[0]?.[0];
  const prefer = (list: KnownName[]) => list.find((k) => k.kind === promptKind) ?? list[0];
  const knownExact = prefer(known.filter((k) => k.norm === n || squash(k.norm) === sn));

  // 3. typo, part or start of an answer for this prompt (see searchAnswers)
  const { hits, via } = searchAnswers(n, answers, !!knownExact);
  if (hits.length === 1) return { kind: "correct", id: hits[0].id, name: hits[0].name, corrected: { from: input.trim(), to: hits[0].name, via } };
  if (hits.length > 1) return { kind: "ambiguous" };

  // 4. real thing, wrong prompt
  if (knownExact) return { kind: "wrong_prompt", known: knownExact };
  if (aliasTarget) {
    const t = normalize(aliasTarget);
    const k = prefer(known.filter((x) => x.norm === t));
    if (k) return { kind: "wrong_prompt", known: k, corrected: { from: input.trim(), to: k.name, via: "alias" } };
  }
  const knownNear = closest(n, known);
  if (knownNear) return { kind: "wrong_prompt", known: knownNear, corrected: { from: input.trim(), to: knownNear.name, via: "typo" } };

  return { kind: "unknown" };
}

/** "Name a bow" + Hyperion → "Hyperion isn't a bow." */
export function wrongPromptMessage(promptText: string, name: string): string {
  const what = promptText.replace(/^Name\s+/i, "").replace(/[.?!]$/, "");
  return `${name} isn't ${what}.`;
}
