import "server-only";
import { ABUSE, GAME } from "@/config/game";
import { matchAnswer, wrongPromptMessage } from "@/lib/match";
import { blocksFor, scoreAll, type Scored } from "@/lib/scoring";
import type { AnswerResponse, AnswerView, Mode, PreviewResponse, PromptView, StartResponse } from "@/lib/types";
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

export async function startDig(playerId: string, mode: Mode, test?: { family: unknown; adminToken: unknown }): Promise<StartResponse> {
  const store = getStore();
  if (mode === "test") return startTestDig(playerId, test);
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
    if (p) prompts.push({ id: p.id, text: p.text, hint: p.hint, answerCount: p.answers.length });
  }
  return { mode, day, prompts, localMode: store.mode === "local" };
}

/** Admin test dig: up to promptsPerDig random approved prompts from one category. */
async function startTestDig(playerId: string, test?: { family: unknown; adminToken: unknown }): Promise<StartResponse> {
  const { requireAdmin } = await import("./admin");
  const { familyLabel } = await import("@/config/families");
  requireAdmin(test?.adminToken);
  const family = String(test?.family ?? "");
  const store = getStore();
  const ids = [...(await store.promptFamilies())].filter(([, f]) => f === family).map(([id]) => id);
  if (!ids.length) throw new GameError(`No approved prompts in "${familyLabel(family)}".`, 404);
  const chosen = seededPick(ids, `${playerId}:${Date.now()}:${Math.random()}`, Math.min(GAME.promptsPerDig, ids.length));
  const prompts: PromptView[] = [];
  for (const id of chosen) {
    const p = await store.getPrompt(id);
    if (p) prompts.push({ id: p.id, text: p.text, hint: p.hint, answerCount: p.answers.length });
  }
  return { mode: "test", category: familyLabel(family), day: today(), prompts, localMode: store.mode === "local" };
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
    case "mob": {
      // SkyBlock mob types from the data: "Wither, Skeletal" → "Wither and Skeletal mob"
      const types = (k.type ?? "").split(",").map((s) => s.trim()).filter((s) => s && s !== "None!" && !s.includes("("));
      return types.length ? `${types.join(" and ")} mob` : "mob";
    }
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
  // test digs never count; practice and daily do (once per player per prompt per day)
  const counted = tok.m !== "test" && await store.recordPick({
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

/**
 * How deep everyone else's daily digs went, for the end screen. A dig's depth is rebuilt from its
 * saved answers (one per prompt; misses and timeouts save nothing, so they add 0), each scored as
 * the answer scores now. Every day so far counts, minus the asking player's dig on `day`.
 * Digs left before the end count with the depth they reached.
 */
export async function otherDepths(playerId: string, day: string): Promise<{ depths: number[] }> {
  const store = getStore();
  const picks = await store.dailyPicks();
  const blocks = new Map<number, Map<string, number>>();
  for (const id of new Set(picks.map((p) => p.promptId))) {
    const p = await store.getPrompt(id);
    if (!p) continue;
    const scored = scoreAll(p.answers);
    blocks.set(id, new Map([...scored].map(([eid, s]) => [eid, blocksFor(s.points)])));
  }
  const digs = new Map<string, number>();
  for (const p of picks) {
    if (p.player === playerId && p.day === day) continue;
    const k = `${p.player}|${p.day}`;
    digs.set(k, (digs.get(k) ?? 0) + (p.entityId ? (blocks.get(p.promptId)?.get(p.entityId) ?? 0) : 0));
  }
  return { depths: [...digs.values()].sort((a, b) => a - b) };
}

/**
 * What the typed text would be read as, for the live "Matches: …" line under the input. Returns the
 * name and rarity whether or not it's right for this prompt (a wrong-prompt match shows too), so the
 * preview never says if a guess is correct; submitting does.
 */
export async function preview(opts: { playerId: string; token: unknown; input: string }): Promise<PreviewResponse> {
  const store = getStore();
  const tok = readToken<RevealToken>(opts.token);
  if (!tok || tok.u !== opts.playerId) throw new GameError("Invalid or expired prompt token.", 400);
  if (Date.now() - tok.t > (GAME.secondsPerPrompt + 3) * 1000) return { match: null };
  if (!(await store.hitRateLimit(`pv:${opts.playerId}`, ABUSE.previewsPerMinute))) return { match: null };
  const prompt = await store.getPrompt(tok.p);
  if (!prompt) throw new GameError("Prompt not found.", 404);
  const [aliases, known] = await Promise.all([store.aliases(), store.knownNames()]);
  const m = matchAnswer((opts.input ?? "").slice(0, 80), prompt.answers, aliases, known);
  if (m.kind === "correct") {
    const a = prompt.answers.find((x) => x.id === m.id)!;
    return { match: { name: a.name, rarity: a.rarity, kind: a.kind } };
  }
  if (m.kind === "wrong_prompt") return { match: { name: m.known.name, rarity: m.known.rarity, kind: m.known.kind } };
  return { match: null };
}
