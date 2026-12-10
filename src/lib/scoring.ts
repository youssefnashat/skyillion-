/**
 * Rarity scoring. Pure, no I/O.
 * ratio = (picks for this answer / total picks for the prompt) × number of valid answers
 * picks = seed (cold start) + real (counted player picks).
 */
import { GAME, TIERS, type TierId } from "@/config/game";

export interface AnswerCount {
  id: string;
  seed: number;
  real: number;
}

export function tierFor(ratio: number) {
  return TIERS.find((t) => ratio >= t.minRatio) ?? TIERS[TIERS.length - 1];
}

export interface Scored {
  id: string;
  picks: number;
  ratio: number;
  pct: number;
  tier: TierId;
  points: number;
}

/** Score every answer of a prompt. */
export function scoreAll(answers: AnswerCount[]): Map<string, Scored> {
  const n = answers.length;
  const total = answers.reduce((s, a) => s + a.seed + a.real, 0) || 1;
  const out = new Map<string, Scored>();
  for (const a of answers) {
    const picks = a.seed + a.real;
    const ratio = (picks / total) * n;
    const t = tierFor(ratio);
    out.set(a.id, { id: a.id, picks, ratio, pct: (picks / total) * 100, tier: t.id, points: t.points });
  }
  return out;
}

export function blocksFor(points: number): number {
  return Math.round(points * GAME.blocksPerPoint);
}

/** "X% of players picked this": readable rounding (0.04% → "<0.1%"). */
export function formatPct(pct: number): string {
  if (pct < 0.1) return "<0.1%";
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}
