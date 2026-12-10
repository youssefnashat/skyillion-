import { DIG_LAYERS, type DigLayer } from "@/config/game";

/** The dig layer at a depth (in blocks). */
export function layerAt(depth: number): DigLayer {
  let layer: DigLayer = DIG_LAYERS[0];
  for (const l of DIG_LAYERS) if (depth >= l.depth) layer = l;
  return layer;
}

/** "Lapis Quarry in the Deep Caverns", or just "the Hub". */
export function placeName(l: DigLayer): string {
  return l.name === l.island ? `the ${l.island}` : `${l.name} in the ${l.island}`;
}
