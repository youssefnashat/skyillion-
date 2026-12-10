/**
 * Dig layers: purely visual. Depths/colours come from DIG_LAYERS in src/config/game.ts;
 * a few mobs and NPCs per layer are picked from the data for decoration.
 */
import { DIG_LAYERS } from "../../src/config/game";
import { mobBase, type RawData } from "./entities";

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
  return DIG_LAYERS.map((l, i) => {
    // sub-area named in a mob description ("Found in the Lapis Quarry of the Deep Caverns")
    const areaName = l.name.replace(/^The /, "");
    const byArea = d.mobs.filter((m: any) => (m.description ?? "").includes(areaName)).map((m: any) => m.name);
    const byIsland = d.mobs.filter((m: any) => (m.islands ?? []).includes(l.island)).map((m: any) => m.name);
    const mobs = [...new Set([...byArea, ...(byArea.length ? [] : byIsland)])]
      .map((n: string) => mobBase(n))
      .filter((n, k, a) => a.indexOf(n) === k)
      .slice(0, 6);
    const npcs = d.npcs.filter((n: any) => n.island === l.island).map((n: any) => n.name).slice(0, 6);
    return { id: l.id, island: l.island, name: l.name, depth: l.depth, sky: l.sky, block: l.block, sort: i, mobs, npcs };
  });
}
