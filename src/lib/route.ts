import { EXPEDITIONS, FIRST_DAILY_DAY, MAX_DEPTH, type Expedition, type RouteStop, type Upgrade } from "@/config/expeditions";
import type { McIconSpec } from "@/lib/types";
import ROUTE_DATA from "@/config/route-data.json";

export const MINING = EXPEDITIONS.find((e) => e.id === "mining")!;

/** Index of the stop a depth (in blocks) is in. */
export function stopIndex(route: RouteStop[], depth: number): number {
  let k = 0;
  route.forEach((s, i) => {
    if (depth >= s.depth) k = i;
  });
  return k;
}

export const stopAt = (route: RouteStop[], depth: number): RouteStop => route[stopIndex(route, depth)];

/** Where the next stop starts (or the dig's max depth for the last one). */
export const stopEnd = (route: RouteStop[], i: number): number => route[i + 1]?.depth ?? MAX_DEPTH;

/**
 * Camera position in sections for a depth: the stop's section, drifting down a little (a tenth of a
 * screen) as you go through it, so the stop you're in is always the one in view. DigScene glides
 * between positions, so the step from one stop to the next is animated.
 */
export function cameraAt(route: RouteStop[], depth: number): number {
  const i = stopIndex(route, depth);
  const start = route[i].depth;
  const f = Math.min(1, Math.max(0, (depth - start) / Math.max(1, stopEnd(route, i) - start)));
  return i + 0.1 * f;
}

/** Index of the upgrade held at a depth. */
export function upgradeIndex(ex: Expedition, depth: number): number {
  let k = 0;
  ex.upgrades.forEach((u, i) => {
    if (depth >= u.depth) k = i;
  });
  return k;
}

export const upgradeAt = (ex: Expedition, depth: number): Upgrade => ex.upgrades[upgradeIndex(ex, depth)];

/** Tool rarity and Mining Speed, from data/tools.json. */
type ToolStats = { rarity: string; miningSpeed: number | null; icon: McIconSpec | null };
export function toolStats(name: string): ToolStats {
  return (ROUTE_DATA.tools as Record<string, ToolStats>)[name] ?? { rarity: "COMMON", miningSpeed: null, icon: null };
}

/** Islands in route order, each with the depth range it covers (for the phone strip). */
export function islands(route: RouteStop[]): { island: string; from: number; to: number; color: string }[] {
  const out: { island: string; from: number; to: number; color: string }[] = [];
  route.forEach((s, i) => {
    const last = out[out.length - 1];
    if (last && last.island === s.island) last.to = stopEnd(route, i);
    else out.push({ island: s.island, from: s.depth, to: stopEnd(route, i), color: s.color });
  });
  return out;
}

/** "Lapis Quarry in the Deep Caverns", or just "the Hub". */
export function placeName(s: RouteStop): string {
  return s.name === s.island ? `the ${s.island}` : `${s.name} in the ${s.island}`;
}

/**
 * What the Lift panel lists: the floors of the current island and then the next island; on a
 * one-floor island, the next few islands instead. Always includes the current stop.
 */
export function liftStops(route: RouteStop[], depth: number, max = 7): RouteStop[] {
  const cur = stopAt(route, depth);
  const floors = route.filter((s) => s.island === cur.island);
  if (floors.length > 1) {
    const next = route.find((s) => s.depth > floors[floors.length - 1].depth);
    return [...floors, ...(next ? [next] : [])].slice(0, max);
  }
  const firsts = route.filter((s, i) => i === 0 || route[i - 1].island !== s.island);
  const at = firsts.findIndex((s) => s.island === cur.island);
  return firsts.slice(at, at + 5);
}

/** The daily dig's number: day 1 is FIRST_DAILY_DAY. */
export function digNumber(day: string): number {
  return Math.max(1, Math.round((Date.parse(day) - Date.parse(FIRST_DAILY_DAY)) / 86_400_000) + 1);
}

/** A fake server name for the chat, in Hypixel's style: "dig12D". */
export function serverName(day: string, stop: number): string {
  return `dig${digNumber(day)}${String.fromCharCode(65 + (stop % 26))}`;
}

const SEASONS = ["Early Spring", "Spring", "Late Spring", "Early Summer", "Summer", "Late Summer", "Early Autumn", "Autumn", "Late Autumn", "Early Winter", "Winter", "Late Winter"];
const ordinal = (n: number) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

/**
 * The in-game date and time, for the scoreboard. SkyBlock's calendar runs on real time: a day is
 * 20 minutes, a month 31 days, a year 12 months, counted from the SkyBlock epoch (11 June 2019).
 * The clock shows 10-minute steps, like the game's sidebar.
 */
export function skyblockTime(now = Date.now()): { date: string; time: string; night: boolean } {
  const EPOCH = 1560275700000;
  const DAY = 20 * 60_000;
  const elapsed = now - EPOCH;
  const days = Math.floor(elapsed / DAY);
  const month = Math.floor(days / 31) % 12;
  const date = `${SEASONS[month]} ${ordinal((days % 31) + 1)}`;
  const minutes = Math.floor(((elapsed % DAY) / DAY) * 24 * 60);
  const h = Math.floor(minutes / 60);
  const m = Math.floor((minutes % 60) / 10) * 10;
  const night = h >= 19 || h < 6;
  const time = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
  return { date, time, night };
}

/** Time until the next daily dig (UTC midnight), "03:16". */
export function untilNextDaily(now = Date.now()): string {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const mins = Math.max(0, Math.floor((next.getTime() - now) / 60_000));
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}
