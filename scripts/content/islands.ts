/**
 * Dig stops for the islands table: purely visual. Depths and colours come from the Mining
 * route in src/config/expeditions.ts; a few NPCs per island are picked from the data.
 */
import { MINING_ROUTE } from "../../src/config/expeditions";
import type { RawData } from "./entities";

export interface IslandRow {
  id: string;
  island: string;
  name: string;
  depth: number;
  sky: string;
  block: string;
  sort: number;
  mobs: string[];
  npcs: string[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function buildIslands(d: RawData): IslandRow[] {
  return MINING_ROUTE.map((l, i) => {
    const npcs = d.npcs.filter((n: any) => n.island === l.island).map((n: any) => n.name).slice(0, 6);
    return { id: l.id, island: l.island, name: l.name, depth: l.depth, sky: l.color, block: l.look.wall, sort: i, mobs: [], npcs };
  });
}
