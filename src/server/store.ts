import "server-only";
import type { McIconSpec } from "@/lib/types";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { KnownName } from "@/lib/match";

/** One answer of a prompt with everything the game needs to show it. */
export interface AnswerRow {
  id: string;
  name: string;
  norm: string;
  kind: string;
  rarity: string | null;
  type: string | null;
  icon: McIconSpec | null;
  tooltip: string[];
  weight: number;
  seed: number;
  real: number;
}

export interface PromptData {
  id: number;
  text: string;
  hint: string | null;
  answers: AnswerRow[];
}

export interface PickArgs {
  playerId: string;
  promptId: number;
  day: string;
  entityId: string;
  ms: number;
  ipHash: string;
  counted: boolean;
}

export interface DailyPick {
  player: string;
  day: string;
  promptId: number;
  entityId: string | null;
}

export interface Store {
  mode: "supabase" | "local";
  approvedPromptIds(): Promise<number[]>;
  /** Approved prompt id → its category (family), for admin test digs. */
  promptFamilies(): Promise<Map<number, string>>;
  getPrompt(id: number): Promise<PromptData | null>;
  aliases(): Promise<Map<string, string>>;
  knownNames(): Promise<KnownName[]>;
  /** Returns the day's prompt ids, creating them with `make` if missing (first caller wins). */
  daily(day: string, make: () => number[]): Promise<number[]>;
  recordPick(a: PickArgs): Promise<boolean>;
  /** Every saved answer on a daily dig's prompts (for the end screen's "deeper than X%" chart). */
  dailyPicks(): Promise<DailyPick[]>;
  hitRateLimit(key: string, limit: number): Promise<boolean>;
  touchPlayer(id: string): Promise<void>;
}

/** Tiny TTL cache so hot lookups (aliases, known names, approved ids) don't hit the DB each request. */
function cached<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let at = 0;
  let val: Promise<T> | null = null;
  return () => {
    const now = Date.now();
    if (!val || now - at > ms) {
      at = now;
      val = load().catch((e) => {
        val = null;
        throw e;
      });
    }
    return val;
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------- Supabase
class SupabaseStore implements Store {
  mode = "supabase" as const;
  constructor(private db: SupabaseClient) {}

  private async all(table: string, cols: string, filter?: (q: any) => any): Promise<any[]> {
    const out: any[] = [];
    for (let from = 0; ; from += 1000) {
      let q = this.db.from(table).select(cols).range(from, from + 999);
      if (filter) q = filter(q);
      const { data, error } = await q;
      if (error) throw new Error(`${table}: ${error.message}`);
      out.push(...(data ?? []));
      if (!data || data.length < 1000) return out;
    }
  }

  approvedPromptIds = cached(60_000, async () =>
    (await this.all("prompts", "id", (q) => q.eq("status", "approved"))).map((r) => Number(r.id)),
  );

  promptFamilies = cached(60_000, async () =>
    new Map((await this.all("prompts", "id,family", (q) => q.eq("status", "approved"))).map((r) => [Number(r.id), String(r.family)])),
  );

  aliases = cached(60_000, async () => {
    const rows = await this.all("aliases", "term,target", (q) => q.eq("enabled", true));
    return new Map(rows.map((r) => [r.term, r.target]));
  });

  knownNames = cached(10 * 60_000, async () =>
    (await this.all("known_names", "name,norm,kind,type,rarity")) as KnownName[],
  );

  async getPrompt(id: number): Promise<PromptData | null> {
    const { data: p, error } = await this.db.from("prompts").select("id,text,hint").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) return null;
    const rows = await this.all(
      "prompt_answers",
      "entity_id,seed_picks,real_picks,entities(name,norm,kind,rarity,type,icon,tooltip,weight)",
      (q) => q.eq("prompt_id", id).eq("removed", false),
    );
    return {
      id: Number(p.id),
      text: p.text,
      hint: p.hint ?? null,
      answers: rows.map((r) => ({
        id: r.entity_id,
        name: r.entities.name,
        norm: r.entities.norm,
        kind: r.entities.kind,
        rarity: r.entities.rarity,
        type: r.entities.type,
        icon: r.entities.icon,
        tooltip: r.entities.tooltip ?? [],
        weight: r.entities.weight,
        seed: Number(r.seed_picks),
        real: Number(r.real_picks),
      })),
    };
  }

  async daily(day: string, make: () => number[]): Promise<number[]> {
    const get = async () => {
      const { data, error } = await this.db.from("daily").select("prompt_ids").eq("day", day).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? (data.prompt_ids as number[]).map(Number) : null;
    };
    const existing = await get();
    if (existing) return existing;
    const ids = make();
    const { error } = await this.db.from("daily").upsert({ day, prompt_ids: ids }, { onConflict: "day", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return (await get()) ?? ids;
  }

  async recordPick(a: PickArgs): Promise<boolean> {
    const { data, error } = await this.db.rpc("record_pick", {
      p_player: a.playerId, p_prompt: a.promptId, p_day: a.day, p_entity: a.entityId, p_ms: a.ms, p_ip: a.ipHash, p_counted: a.counted,
    });
    if (error) throw new Error(error.message);
    return !!data;
  }

  dailyPicks = cached(60_000, async (): Promise<DailyPick[]> => {
    const days = await this.all("daily", "day,prompt_ids");
    const daily = new Map(days.map((d) => [String(d.day), new Set((d.prompt_ids as number[]).map(Number))]));
    if (!daily.size) return [];
    const rows = await this.all("picks", "player_id,prompt_id,day,entity_id", (q) => q.in("day", [...daily.keys()]));
    return rows
      .filter((r) => daily.get(String(r.day))?.has(Number(r.prompt_id)))
      .map((r) => ({ player: r.player_id, day: String(r.day), promptId: Number(r.prompt_id), entityId: r.entity_id }));
  });

  async hitRateLimit(key: string, limit: number): Promise<boolean> {
    const { data, error } = await this.db.rpc("hit_rate_limit", { p_key: key, p_limit: limit });
    if (error) throw new Error(error.message);
    return !!data;
  }

  async touchPlayer(id: string): Promise<void> {
    const { error } = await this.db.from("players").upsert({ id, last_seen: new Date().toISOString() }, { onConflict: "id" });
    if (error) throw new Error(error.message);
  }
}

// ---------------------------------------------------------------- Local (dev without Supabase)
/** Runs off generated/content.json with in-memory picks. Every generated prompt counts as approved. */
class LocalStore implements Store {
  mode = "local" as const;
  private content: any;
  private picks = new Set<string>();
  private pickRows: DailyPick[] = [];
  private real = new Map<string, number>();
  private days = new Map<string, number[]>();
  private limits = new Map<string, number>();

  constructor() {
    const file = path.join(process.cwd(), "generated", "content.json");
    if (!fs.existsSync(file)) throw new Error("generated/content.json missing: run `npm run content` (or set up Supabase)");
    this.content = JSON.parse(fs.readFileSync(file, "utf8"));
    this.content.entityById = new Map(this.content.entities.map((e: any) => [e.id, e]));
  }

  async approvedPromptIds() {
    return this.content.prompts.map((_: unknown, i: number) => i + 1);
  }

  async promptFamilies() {
    return new Map<number, string>(this.content.prompts.map((p: { family: string }, i: number) => [i + 1, p.family]));
  }

  async getPrompt(id: number): Promise<PromptData | null> {
    const p = this.content.prompts[id - 1];
    if (!p) return null;
    return {
      id,
      text: p.text,
      hint: p.hint ?? null,
      answers: p.answers.map((a: any) => {
        const e = this.content.entityById.get(a.id);
        return {
          id: e.id, name: e.name, norm: e.norm, kind: e.kind, rarity: e.rarity, type: e.type, icon: e.icon,
          tooltip: e.tooltip, weight: e.weight, seed: a.seed, real: this.real.get(`${id}|${e.id}`) ?? 0,
        };
      }),
    };
  }

  async aliases() {
    return new Map<string, string>(this.content.aliases.map((a: any) => [a.term, a.target]));
  }

  async knownNames() {
    return this.content.names as KnownName[];
  }

  async daily(day: string, make: () => number[]) {
    if (!this.days.has(day)) this.days.set(day, make());
    return this.days.get(day)!;
  }

  async recordPick(a: PickArgs) {
    const k = `${a.playerId}|${a.promptId}|${a.day}`;
    if (this.picks.has(k)) return false;
    this.picks.add(k);
    if (this.days.get(a.day)?.includes(a.promptId)) this.pickRows.push({ player: a.playerId, day: a.day, promptId: a.promptId, entityId: a.entityId });
    if (!a.counted) return false;
    const rk = `${a.promptId}|${a.entityId}`;
    this.real.set(rk, (this.real.get(rk) ?? 0) + 1);
    return true;
  }

  async dailyPicks() {
    return this.pickRows;
  }

  async hitRateLimit(key: string, limit: number) {
    const k = `${key}|${Math.floor(Date.now() / 60_000)}`;
    const n = (this.limits.get(k) ?? 0) + 1;
    this.limits.set(k, n);
    return n <= limit;
  }

  async touchPlayer() {}
}

let store: Store | null = null;

export function getStore(): Store {
  if (store) return store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // SKYILLION_LOCAL=1 forces the in-memory store even when Supabase is configured (for local testing only)
  if (process.env.SKYILLION_LOCAL === "1") {
    store = new LocalStore();
  } else if (url && key) {
    store = new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  } else {
    if (process.env.NODE_ENV === "production") throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
    store = new LocalStore();
  }
  return store;
}
