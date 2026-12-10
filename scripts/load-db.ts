/**
 * Step 2 of the loader: generated/content.json → Supabase.
 *   npm run load          (runs `npm run content` first)
 *
 * Safe to re-run after updating /data. It never throws away admin work:
 *  - prompts keep their status (approved/rejected) and any edited wording; new ones arrive as "pending";
 *    prompts the generator no longer produces are flagged `stale` (not deleted).
 *  - answers keep real pick counts and admin removals; only seed picks are refreshed.
 *    Generated answers that disappeared from the data are marked removed.
 *  - aliases added or edited in admin are left alone; disabled aliases stay disabled.
 * Needs env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (from .env.local).
 */
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const ROOT = path.resolve(__dirname, "..");

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function selectAll(db: SupabaseClient, table: string, columns: string, filter?: (q: any) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(table).select(columns).range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

async function inBatches<T>(rows: T[], size: number, fn: (batch: T[]) => Promise<void>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

function check(error: { message: string } | null, what: string) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

async function main() {
  loadEnv();
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  const db = createClient(url, key, { auth: { persistSession: false } });

  const content = JSON.parse(fs.readFileSync(path.join(ROOT, "generated", "content.json"), "utf8"));

  // ---- entities
  const entityRows = content.entities.map((e: any) => ({
    id: e.id, kind: e.kind, name: e.name, norm: e.norm, rarity: e.rarity, category: e.category, type: e.type,
    dungeon: e.dungeon, fire_sale: e.fireSale, legacy: e.legacy, icon: e.icon, wiki: e.wiki, tooltip: e.tooltip,
    weight: e.weight, updated_at: new Date().toISOString(),
  }));
  await inBatches(entityRows, 500, async (b) => check((await db.from("entities").upsert(b)).error, "entities"));
  console.log(`entities: ${entityRows.length}`);

  // ---- known names (derived; replaced wholesale)
  check((await db.from("known_names").delete().neq("norm", "\u0000")).error, "known_names clear");
  const seen = new Set<string>();
  const nameRows = content.names
    .map((n: any) => ({ norm: n.norm, name: n.name, kind: n.kind, type: n.type, rarity: n.rarity }))
    .filter((n: any) => {
      const k = `${n.norm}|${n.name}|${n.kind}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  await inBatches(nameRows, 1000, async (b) => check((await db.from("known_names").insert(b)).error, "known_names"));
  console.log(`known names: ${nameRows.length}`);

  // ---- aliases (don't touch admin rows; don't send `enabled` so disabled ones stay disabled)
  const existingAliases = await selectAll(db, "aliases", "term,source");
  const adminTerms = new Set(existingAliases.filter((a) => a.source === "admin").map((a) => a.term));
  const aliasRows = content.aliases.filter((a: any) => !adminTerms.has(a.term)).map((a: any) => ({ term: a.term, target: a.target, source: a.source }));
  await inBatches(aliasRows, 500, async (b) => check((await db.from("aliases").upsert(b)).error, "aliases"));
  console.log(`aliases: ${aliasRows.length} upserted (${adminTerms.size} admin aliases kept)`);

  // ---- prompts
  const existing = await selectAll(db, "prompts", "id,gen_key,text_edited", (q) => q.not("gen_key", "is", null));
  const byKey = new Map<string, any>(existing.map((p) => [p.gen_key, p]));
  const newRows = content.prompts.filter((p: any) => !byKey.has(p.key));
  await inBatches(newRows, 500, async (b: any[]) => {
    const { data, error } = await db
      .from("prompts")
      .insert(b.map((p) => ({ gen_key: p.key, family: p.family, text: p.text, generated_text: p.text, hint: p.hint ?? null, status: "pending", source: "generated" })))
      .select("id,gen_key,text_edited");
    check(error, "prompts insert");
    for (const r of data ?? []) byKey.set(r.gen_key, r);
  });
  let updated = 0;
  for (const p of content.prompts) {
    const row = byKey.get(p.key);
    if (newRows.includes(p)) continue;
    const patch: any = { family: p.family, generated_text: p.text, hint: p.hint ?? null, stale: false, updated_at: new Date().toISOString() };
    if (!row.text_edited) patch.text = p.text;
    check((await db.from("prompts").update(patch).eq("id", row.id)).error, "prompts update");
    updated++;
  }
  const liveKeys = new Set(content.prompts.map((p: any) => p.key));
  const staleIds = existing.filter((p) => !liveKeys.has(p.gen_key)).map((p) => p.id);
  if (staleIds.length) check((await db.from("prompts").update({ stale: true }).in("id", staleIds)).error, "prompts stale");
  console.log(`prompts: ${newRows.length} new (pending), ${updated} refreshed, ${staleIds.length} flagged stale`);

  // ---- prompt answers (send only seed_picks on conflict, so real_picks/removed/source are kept)
  const answerRows: any[] = [];
  for (const p of content.prompts) {
    const pid = byKey.get(p.key).id;
    for (const a of p.answers) answerRows.push({ prompt_id: pid, entity_id: a.id, seed_picks: a.seed });
  }
  await inBatches(answerRows, 1000, async (b) => check((await db.from("prompt_answers").upsert(b, { onConflict: "prompt_id,entity_id" })).error, "prompt_answers"));
  const want = new Set(answerRows.map((r) => `${r.prompt_id}|${r.entity_id}`));
  const genPromptIds = new Set([...byKey.values()].map((r) => r.id));
  const current = await selectAll(db, "prompt_answers", "prompt_id,entity_id,source,removed", (q) => q.eq("source", "generated").eq("removed", false));
  const gone = current.filter((r) => genPromptIds.has(r.prompt_id) && !want.has(`${r.prompt_id}|${r.entity_id}`));
  for (const r of gone)
    check((await db.from("prompt_answers").update({ removed: true }).eq("prompt_id", r.prompt_id).eq("entity_id", r.entity_id)).error, "answers removed");
  console.log(`answers: ${answerRows.length} upserted, ${gone.length} no longer in data (marked removed)`);

  // ---- islands
  await inBatches(content.islands, 100, async (b) => check((await db.from("islands").upsert(b)).error, "islands"));
  const ids = content.islands.map((i: any) => i.id);
  check((await db.from("islands").delete().not("id", "in", `(${ids.join(",")})`)).error, "islands prune");
  console.log(`islands: ${ids.length}`);
  console.log("done.");
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
