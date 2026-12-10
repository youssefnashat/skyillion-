import "server-only";
import { ABUSE, GAME } from "@/config/game";
import { matchAnswer, wrongPromptMessage } from "@/lib/match";
import { blocksFor, scoreAll, type Scored } from "@/lib/scoring";
import type { AnswerResponse, AnswerView, Mode, PromptView, StartResponse } from "@/lib/types";
import { getStore, type AnswerRow } from "./store";
import { makeToken, readToken } from "./security";

export class GameError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** The game day, in UTC: everyone gets the same daily prompts. */
export function today(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Deterministic shuffle seeded by a string (the date). */
export function seededPick(ids: number[], seed: string, n: number): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = [...ids].sort((x, y) => x - y);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export async function startDig(playerId: string, mode: Mode): Promise<StartResponse> {
  const store = getStore();
  await store.touchPlayer(playerId);
  const ids = await store.approvedPromptIds();
  const n = GAME.promptsPerDig;
  if (ids.length < n) throw new GameError(`Only ${ids.length} prompts are approved; a dig needs ${n}. Approve more in /admin.`, 503);
  const day = today();
  const chosen =
    mode === "daily"
      ? await store.daily(day, () => seededPick(ids, day, n))
      : seededPick(ids, `${playerId}:${Date.now()}:${Math.random()}`, n);
  const prompts: PromptView[] = [];
  for (const id of chosen) {
    const p = await store.getPrompt(id);
    if (p) prompts.push({ id: p.id, text: p.text, answerCount: p.answers.length });
  }
  return { mode, day, prompts, localMode: store.mode === "local" };
}

interface RevealToken {
  p: number; // prompt id
  u: string; // player id
  m: Mode;
  t: number; // revealed at (server ms)
}

export function reveal(playerId: string, promptId: number, mode: Mode) {
  const t = Date.now();
  return { token: makeToken({ p: promptId, u: playerId, m: mode, t } satisfies RevealToken), revealedAt: t };
}

function view(a: AnswerRow, s: Scored): AnswerView {
  return {
    id: a.id, name: a.name, kind: a.kind, rarity: a.rarity, type: a.type, icon: a.icon, tooltip: a.tooltip,
    tier: s.tier, pct: s.pct, points: s.points,
  };
}

/** Most-picked answers, and "deep cuts": well-known answers that still score Legendary/Mythic. */
function summarize(answers: AnswerRow[], scored: Map<string, Scored>, exclude?: string) {
  const byPicks = [...answers].sort((a, b) => scored.get(b.id)!.picks - scored.get(a.id)!.picks);
  const topAnswers = byPicks.slice(0, 3).map((a) => view(a, scored.get(a.id)!));
  const top = new Set(topAnswers.map((a) => a.id));
  const pool = answers.filter((a) => !top.has(a.id) && a.id !== exclude);
  const rare = pool.filter((a) => ["LEGENDARY", "MYTHIC"].includes(scored.get(a.id)!.tier));
  // when nothing is that rare yet (e.g. all tied at the start), fall back to the least-picked answers
  const deepCuts = (rare.length ? rare.sort((a, b) => b.weight - a.weight) : pool.sort((a, b) => scored.get(a.id)!.picks - scored.get(b.id)!.picks || b.weight - a.weight))
    .slice(0, 3)
    .map((a) => view(a, scored.get(a.id)!));
  return { answerCount: answers.length, topAnswers, deepCuts };
}

const article = (s: string) => (/^[aeiou]/i.test(s) ? "an" : "a");

/** "Legendary sword", "pet", "mob", "NPC"… for the wrong-prompt message. */
function describe(k: { kind: string; type: string | null; rarity: string | null }): string {
  const cap = (s: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : "");
  switch (k.kind) {
    case "item":
      return k.type ? [cap(k.rarity), k.type.toLowerCase()].filter(Boolean).join(" ") : "";
    case "armor_set":
      return "armor set";
    case "pet":
      return "pet";
    case "mob":
      return "mob";
    case "npc":
      return "NPC";
    case "mayor":
      return "mayor";
    case "mayor_perk":
      return "mayor perk";
    case "rune":
      return "rune";
    default:
      return "";
  }
}

export async function answer(opts: {
  playerId: string;
  token: unknown;
  input: string;
  timedOut: boolean;
  ipHash: string;
}): Promise<AnswerResponse> {
  const store = getStore();
  const tok = readToken<RevealToken>(opts.token);
  if (!tok || tok.u !== opts.playerId) throw new GameError("Invalid or expired prompt token.", 400);
  const now = Date.now();
  const ms = now - tok.t;
  if (ms > 10 * 60_000) throw new GameError("This prompt expired. Start a new dig.", 400);

  const okPlayer = await store.hitRateLimit(`p:${opts.playerId}`, ABUSE.perPlayerPerMinute);
  const okIp = await store.hitRateLimit(`ip:${opts.ipHash}`, ABUSE.perIpPerMinute);
  if (!okPlayer || !okIp) throw new GameError("Slow down! Too many answers in a minute.", 429);

  const prompt = await store.getPrompt(tok.p);
  if (!prompt) throw new GameError("Prompt not found.", 404);
  const input = (opts.input ?? "").slice(0, 80);
  const scoredBefore = scoreAll(prompt.answers);
  const base = { input, points: 0, blocks: 0, counted: false };
  const over = (message: string, result: AnswerResponse["result"] = "timeout"): AnswerResponse => ({
    ...base, result, message, final: true, summary: summarize(prompt.answers, scoredBefore),
  });

  // The server clock is the judge, with a little grace for latency. Past that, nothing scores.
  if (ms > (GAME.secondsPerPrompt + 3) * 1000) return over("Out of time!");

  // Wrong guesses don't end the prompt: the player keeps guessing until the timer runs out.
  // When it does (timedOut), whatever is in the box is judged one last time; only a miss scores 0.
  const [aliases, known] = await Promise.all([store.aliases(), store.knownNames()]);
  const m = matchAnswer(input, prompt.answers, aliases, known);

  if (m.kind !== "correct") {
    let message = "Type an answer first.";
    if (m.kind === "unknown") message = `"${input}" doesn't match anything in SkyBlock.`;
    if (m.kind === "ambiguous") message = `"${input}" fits more than one answer. Type more of the name.`;
    if (m.kind === "wrong_prompt") {
      const what = describe(m.known);
      message = wrongPromptMessage(prompt.text, m.known.name) + (what ? ` (It's ${article(what)} ${what}.)` : "");
    }
    if (opts.timedOut) return over(m.kind === "empty" ? "Out of time!" : `Out of time! ${message}`);
    return { ...base, result: m.kind, corrected: m.kind === "wrong_prompt" ? m.corrected : undefined, message, final: false };
  }

  // correct: count the pick (once per player per prompt per day, only at human speed)
  const counted = await store.recordPick({
    playerId: opts.playerId, promptId: prompt.id, day: today(), entityId: m.id, ms, ipHash: opts.ipHash,
    counted: ms >= ABUSE.minAnswerMs,
  });
  const answers = counted ? prompt.answers.map((a) => (a.id === m.id ? { ...a, real: a.real + 1 } : a)) : prompt.answers;
  const scored = scoreAll(answers);
  const row = answers.find((a) => a.id === m.id)!;
  const s = scored.get(m.id)!;
  return {
    result: "correct",
    input,
    corrected: m.corrected,
    answer: view(row, s),
    message: `${row.name}!`,
    points: s.points,
    blocks: blocksFor(s.points),
    counted,
    final: true,
    summary: summarize(answers, scored, m.id),
  };
}
