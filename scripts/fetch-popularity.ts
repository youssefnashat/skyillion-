/**
 * Fetches real-world popularity signals for every answer and saves them to data/popularity.json.
 *   npm run popularity      (then `npm run load` to push the new starting picks)
 *
 * Sources (both public, no key, no personal data sent):
 *   1. Hypixel's live auction house (api.hypixel.net/v2/skyblock/auctions): how many listings
 *      each item, pet or armor set has right now. A rough "how many players own / trade this".
 *   2. The official Hypixel SkyBlock Wiki (hypixelskyblock.minecraft.wiki/api.php): how many wiki
 *      articles link to each answer's page. Works for mobs, NPCs, mayors and the rest too.
 *
 * These only reorder the starting picks (see weightOf in scripts/content/signals.ts).
 * Real player picks take over as people play.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- raw JSON from external APIs */
import fs from "node:fs";
import path from "node:path";
import { buildContent } from "./build-content";
import { normalize } from "../src/lib/normalize";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data", "popularity.json");
const UA = "skyillion-content-script";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string, tries = 4): Promise<any> {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA } });
      if (res.ok) return await res.json();
      if (res.status === 429 || res.status >= 500) {
        await sleep(2000 * (i + 1));
        continue;
      }
      throw new Error(`${res.status} ${url}`);
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(1500 * (i + 1));
    }
  }
}

async function auctionCounts(byNorm: Map<string, string[]>, setPieces: Map<string, string[]>) {
  const counts: Record<string, number> = {};
  const first = await getJson("https://api.hypixel.net/v2/skyblock/auctions?page=0");
  const pages: number = first.totalPages;
  let listings = 0;
  let matched = 0;
  for (let p = 0; p < pages; p++) {
    const data = p === 0 ? first : await getJson(`https://api.hypixel.net/v2/skyblock/auctions?page=${p}`);
    for (const a of data.auctions ?? []) {
      listings++;
      // "§6[Lvl 100] Golden Dragon", "Withered Hyperion ✪✪✪✪✪" → strip colour codes, levels, stars
      const raw = String(a.item_name ?? "")
        .replace(/§./g, "")
        .replace(/\[Lvl \d+\]/i, "");
      const words = normalize(raw).split(" ").filter(Boolean);
      // reforges sit in front of the name ("Withered", "Very Wise"): drop up to 3 leading words
      for (let i = 0; i <= Math.min(3, words.length - 1); i++) {
        const ids = byNorm.get(words.slice(i).join(" "));
        if (ids) {
          for (const id of ids) counts[id] = (counts[id] ?? 0) + 1;
          matched++;
          break;
        }
      }
    }
    process.stdout.write(`\rauctions: page ${p + 1}/${pages}`);
    await sleep(150);
  }
  // a full armor set is as popular as its pieces together
  for (const [setId, pieces] of setPieces) {
    const n = pieces.reduce((s, id) => s + (counts[id] ?? 0), 0);
    if (n) counts[setId] = n;
  }
  console.log(`\nauctions: ${listings} listings, ${matched} matched an answer`);
  return { counts, listings };
}

/** Number of wiki articles linking to each title (redirects followed), 50 titles per request. */
async function wikiLinks(titles: Map<string, string[]>) {
  const API = "https://hypixelskyblock.minecraft.wiki/api.php";
  const all = [...titles.keys()];
  const counts: Record<string, number> = {};
  const CAP = 40; // continuation requests per batch; very popular pages just hit a high cap
  const failed: string[] = [];
  // one batch of titles; if the wiki rejects it, retry in smaller pieces, then skip what still fails
  const runBatch = async (batch: string[]): Promise<void> => {
    try {
      await linksFor(batch);
    } catch (e) {
      if (batch.length > 5) {
        for (let i = 0; i < batch.length; i += 5) await runBatch(batch.slice(i, i + 5));
      } else {
        failed.push(...batch);
        console.warn(`
wiki: skipped ${batch.join(", ")} (${(e as Error).message.slice(0, 80)})`);
      }
    }
  };
  const linksFor = async (batch: string[]) => {
    const perPage = new Map<string, number>();
    const titleOf = new Map<string, string>(); // resolved page title → our requested title
    let cont: Record<string, string> = {};
    for (let step = 0; step < CAP; step++) {
      const q = new URLSearchParams({
        action: "query", format: "json", prop: "linkshere", lhnamespace: "0", lhlimit: "max", lhprop: "pageid",
        redirects: "1", titles: batch.join("|"), ...cont,
      });
      const data = await getJson(`${API}?${q}`);
      if (step === 0) {
        const norm = new Map<string, string>((data.query?.normalized ?? []).map((n: any) => [n.to, n.from]));
        for (const t of batch) titleOf.set(t, t);
        for (const [to, from] of norm) titleOf.set(to, from);
        for (const r of data.query?.redirects ?? []) titleOf.set(r.to, titleOf.get(r.from) ?? norm.get(r.from) ?? r.from);
      }
      for (const page of Object.values<any>(data.query?.pages ?? {})) {
        if (page.missing !== undefined) continue;
        perPage.set(page.title, (perPage.get(page.title) ?? 0) + (page.linkshere?.length ?? 0));
      }
      if (!data.continue) break;
      cont = data.continue;
      await sleep(400);
    }
    for (const [title, n] of perPage) {
      const asked = titleOf.get(title) ?? title;
      for (const id of titles.get(asked) ?? []) counts[id] = Math.max(counts[id] ?? 0, n);
    }
  };
  for (let b = 0; b < all.length; b += 50) {
    await runBatch(all.slice(b, b + 50));
    process.stdout.write(`\rwiki: ${Math.min(b + 50, all.length)}/${all.length} titles`);
    await sleep(600);
  }
  console.log(`\nwiki: ${Object.keys(counts).length} answers have a page, ${failed.length} titles skipped`);
  return counts;
}

async function main() {
  const c = buildContent();
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "armor_sets.json"), "utf8"));
  const sets = (Array.isArray(raw) ? raw : Object.values(raw)) as { set_id: string; pieces: string[] }[];
  const setPieces = new Map(sets.map((s) => [`SET:${s.set_id}`, s.pieces]));

  // auction names → item / pet / skin answers (every entity that could be listed, not only answers,
  // so armor pieces can count toward their sets)
  const byNorm = new Map<string, string[]>();
  for (const e of c.idx.all.values()) {
    if (!["item", "pet"].includes(e.kind) || !e.norm) continue;
    byNorm.set(e.norm, [...(byNorm.get(e.norm) ?? []), e.id]);
  }

  const titles = new Map<string, string[]>();
  const notNpc = new Set([...c.idx.all.values()].filter((e) => e.kind !== "npc").map((e) => e.norm));
  for (const e of c.entities) {
    // Rift copies of NPCs have their own wiki pages: "Jerry (Rift)"
    // (also Rift NPCs named like a pet, mayor or item: the Rift NPC "Jerry" is "Jerry (Rift)", not the Jerry page)
    const riftNpc = e.kind === "npc" && e.tooltip.includes("Found in: Rift");
    const t = e.id.endsWith("_RIFT") || (riftNpc && notNpc.has(e.norm)) ? `${e.name} (Rift)` : e.name;
    titles.set(t, [...(titles.get(t) ?? []), e.id]);
  }
  // pets' wiki pages are "<Name> Pet"
  for (const e of c.entities) if (e.kind === "pet") titles.set(`${e.name} Pet`, [...(titles.get(`${e.name} Pet`) ?? []), e.id]);

  const { counts: auctions, listings } = await auctionCounts(byNorm, setPieces);
  const wiki = await wikiLinks(titles);

  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        sources: {
          auctions: `api.hypixel.net/v2/skyblock/auctions, ${listings} live listings: listings per answer`,
          wiki: "hypixelskyblock.minecraft.wiki: number of wiki articles linking to the answer's page",
        },
        auctions,
        wiki,
      },
      null,
      0,
    ),
  );
  console.log(`written: ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
