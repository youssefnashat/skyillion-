import "server-only";
import crypto from "node:crypto";
import { familyLabel } from "@/config/families";
import { TIERS, type TierId } from "@/config/game";
import { scoreAll } from "@/lib/scoring";
import { GameError } from "./game";
import { getStore } from "./store";
import { makeToken, readToken } from "./security";

/**
 * Admin mode for testing: `/admin <password>` in the game's chat checks ADMIN_PASSWORD and hands
 * back a signed token (kept in the browser for 30 days). With it the player can start test digs from
 * one prompt category and fill in a random right answer. Test digs never count toward anything.
 */
const DAYS = 30;

interface AdminToken {
  adm: 1;
  exp: number;
}

export function isAdmin(token: unknown): boolean {
  const t = readToken<AdminToken>(token);
  return !!t && t.adm === 1 && t.exp > Date.now();
}

export function requireAdmin(token: unknown) {
  if (!isAdmin(token)) throw new GameError("Admin mode is off or expired. Type /admin <password> first.", 403);
}

export async function adminLogin(password: unknown, ipHash: string): Promise<{ adminToken: string }> {
  const real = process.env.ADMIN_PASSWORD;
  if (!real) throw new GameError("Admin isn't set up: add ADMIN_PASSWORD to the server's environment.", 503);
  if (!(await getStore().hitRateLimit(`adm:${ipHash}`, 10))) throw new GameError("Too many tries. Wait a minute.", 429);
  const a = crypto.createHash("sha256").update(String(password ?? "")).digest();
  const b = crypto.createHash("sha256").update(real).digest();
  if (!crypto.timingSafeEqual(a, b)) throw new GameError("Wrong admin password.", 403);
  return { adminToken: makeToken({ adm: 1, exp: Date.now() + DAYS * 86_400_000 } satisfies AdminToken) };
}

/** Approved prompts per category, with one example each, for the test menu. */
export async function adminCategories(token: unknown) {
  requireAdmin(token);
  const store = getStore();
  const fams = await store.promptFamilies();
  const by = new Map<string, number[]>();
  for (const [id, f] of fams) by.set(f, [...(by.get(f) ?? []), id]);
  const out = [];
  for (const [family, ids] of [...by].sort((x, y) => familyLabel(x[0]).localeCompare(familyLabel(y[0])))) {
    const ex = await store.getPrompt(ids[Math.floor(Math.random() * ids.length)]);
    out.push({ family, label: familyLabel(family), count: ids.length, example: ex?.text ?? "" });
  }
  return { categories: out };
}

/**
 * A random right answer for the open prompt (the prompt token says which one), from the answers
 * that currently score in one of `tiers` (all tiers when none are given).
 */
export async function adminRandomAnswer(token: unknown, promptToken: unknown, playerId: string, tiers: unknown) {
  requireAdmin(token);
  const tok = readToken<{ p: number; u: string; m: string }>(promptToken);
  if (!tok || tok.u !== playerId) throw new GameError("Invalid prompt token.", 400);
  if (tok.m !== "test") throw new GameError("Random answers only work in test digs.", 400);
  const p = await getStore().getPrompt(tok.p);
  if (!p || !p.answers.length) throw new GameError("This prompt has no answers.", 404);
  const ids = new Set<string>(TIERS.map((t) => t.id));
  const want = new Set((Array.isArray(tiers) ? tiers : []).filter((t): t is TierId => ids.has(t)));
  const scored = scoreAll(p.answers);
  const pool = want.size ? p.answers.filter((a) => want.has(scored.get(a.id)!.tier)) : p.answers;
  if (!pool.length) {
    const names = [...want].map((t) => t.charAt(0) + t.slice(1).toLowerCase()).join(" or ");
    throw new GameError(`No ${names} answers on this prompt right now. Pick another rarity.`, 404);
  }
  return { name: pool[Math.floor(Math.random() * pool.length)].name };
}
