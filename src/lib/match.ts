/**
 * Answer matching / autocorrect. Pure, no I/O.
 * Order (answers valid for the current prompt always win):
 *   1. exact name for this prompt          2. slang alias → answer for this prompt
 *   3. small typo of an answer for this prompt
 *   4. part of exactly one answer's name ("safari" → Safari Elephant Skin), typos allowed;
 *      a part that fits several answers is "ambiguous"
 *   5. a real SkyBlock thing, but wrong for this prompt (exact, alias, then typo)
 *   6. unknown
 */
import { MATCHING } from "@/config/game";
import { normalize } from "./normalize";

export interface Candidate {
  id: string;
  name: string;
  norm: string;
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

/** Levenshtein distance with an early exit once it must exceed `limit`. */
export function levenshtein(a: string, b: string, limit = Infinity): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

const squash = (s: string) => s.replace(/ /g, "");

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
const MIN_PARTIAL = 4;

/**
 * Answers whose name contains the input as a run of whole words ("shadow assassin" in
 * "shadow assassin helmet"), within the typo budget. The run must include a word that tells
 * answers apart: not a generic word, and not one most of this prompt's answers share.
 */
function partialMatches(n: string, answers: Candidate[], exactOnly: boolean): Candidate[] {
  const sn = squash(n);
  if (sn.length < MIN_PARTIAL) return [];
  const limit = exactOnly ? 0 : maxEdits(sn.length);
  const tokens = answers.map((a) => a.norm.split(" "));
  const share = new Map<string, number>();
  for (const t of tokens) for (const w of new Set(t)) share.set(w, (share.get(w) ?? 0) + 1);
  const common = (w: string) => GENERIC.has(w) || w.length < 3 || (answers.length >= 4 && share.get(w)! / answers.length > 0.5);

  let best = limit + 1;
  let hits: Candidate[] = [];
  answers.forEach((a, k) => {
    const t = tokens[k];
    let d = limit + 1;
    for (let i = 0; i < t.length; i++)
      for (let j = i; j < t.length; j++) {
        const run = t.slice(i, j + 1);
        if (run.length === t.length) continue; // the whole name is step 1/3's job
        if (run.every(common)) continue;
        const w = run.join("");
        if (w.length > sn.length + limit) break;
        d = Math.min(d, levenshtein(sn, w, limit));
      }
    if (d < best) {
      best = d;
      hits = [a];
    } else if (d === best && d <= limit) hits.push(a);
  });
  return best <= limit ? hits : [];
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

  // 3. typo of a valid answer
  const near = closest(n, answers);
  if (near) return { kind: "correct", id: near.id, name: near.name, corrected: { from: input.trim(), to: near.name, via: "typo" } };

  // 4. part of one answer's name. If the input is itself the name of something real
  //    ("Leather", "Felix"), only an exact part counts, so it isn't "corrected" into Feather Ring.
  const knownExact = known.find((k) => k.norm === n || squash(k.norm) === sn);
  const parts = partialMatches(n, answers, !!knownExact);
  if (parts.length === 1)
    return { kind: "correct", id: parts[0].id, name: parts[0].name, corrected: { from: input.trim(), to: parts[0].name, via: "partial" } };
  if (parts.length > 1) return { kind: "ambiguous" };

  // 5. real thing, wrong prompt
  if (knownExact) return { kind: "wrong_prompt", known: knownExact };
  if (aliasTarget) {
    const t = normalize(aliasTarget);
    const k = known.find((x) => x.norm === t);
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
