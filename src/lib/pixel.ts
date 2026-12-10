/**
 * Procedural pixel art for the dig scene. Everything is drawn here from colour palettes, so the game
 * ships no Minecraft or SkyBlock textures. Browser-only: call from effects, never during render.
 */

type Palette = { base: string[]; ore?: string[]; oreChance?: number; gem?: boolean };

const STONE = ["#7d7d7d", "#6e6e6e", "#8a8a8a", "#747474"];
const DEEPSLATE = ["#4d4d55", "#43434a", "#58585f", "#3c3c42"];

/** Block palettes, keyed by BlockKey in src/config/expeditions.ts (plus log and leaves). */
export const BLOCKS: Record<string, Palette> = {
  dirt: { base: ["#866043", "#79553a", "#96704f", "#6c4b33"] },
  grass: { base: ["#866043", "#79553a", "#96704f", "#6c4b33"] },
  stone: { base: STONE, ore: ["#4a4a4a", "#5a5a5a"], oreChance: 0.25 },
  gold_ore: { base: STONE, ore: ["#fcee4b", "#e8b923", "#fff7a8"], oreChance: 0.45 },
  lapis_ore: { base: STONE, ore: ["#2b54c7", "#1c3a96", "#4f7af0"], oreChance: 0.45 },
  redstone_ore: { base: STONE, ore: ["#e3201b", "#9c0f0b", "#ff5a4a"], oreChance: 0.45 },
  emerald_ore: { base: STONE, ore: ["#41f384", "#17a04a", "#a6ffc8"], oreChance: 0.35 },
  diamond_ore: { base: STONE, ore: ["#5decf5", "#2aa9b0", "#c9fbff"], oreChance: 0.35 },
  obsidian: { base: ["#1b1426", "#140e1d", "#251b35", "#3b2a56"] },
  mithril: { base: ["#5b6a73", "#4f5c64", "#66767f", "#47535a"], ore: ["#5fd3c8", "#3a9e95", "#9ef0e6"], oreChance: 0.5 },
  amethyst: { base: DEEPSLATE, ore: ["#b46be0", "#8a3fc0", "#dca6ff"], oreChance: 0.5, gem: true },
  jade: { base: DEEPSLATE, ore: ["#5fd16b", "#2f9a3d", "#a9f5b0"], oreChance: 0.5, gem: true },
  amber: { base: DEEPSLATE, ore: ["#f0a020", "#b86e08", "#ffd27a"], oreChance: 0.5, gem: true },
  sapphire: { base: DEEPSLATE, ore: ["#3f6be6", "#2441a8", "#8fb0ff"], oreChance: 0.5, gem: true },
  crystal: { base: DEEPSLATE, ore: ["#ff7ad9", "#5decf5", "#f2d23b", "#b46be0"], oreChance: 0.6, gem: true },
  topaz: { base: ["#5a2a1a", "#4a1f12", "#6b3620", "#3d180d"], ore: ["#f2d23b", "#c9a018", "#fff1a0"], oreChance: 0.5, gem: true },
  glacite: { base: ["#a9cfe6", "#94c0dc", "#c4e2f3", "#86b3d1"], ore: ["#e9f7ff", "#6fa3c7"], oreChance: 0.4 },
  umber: { base: ["#6e4a2f", "#5e3e27", "#80583a", "#53361f"], ore: ["#a9cfe6", "#e9f7ff"], oreChance: 0.25 },
  gravel: { base: ["#837a74", "#6f6661", "#958c86", "#5e5652"], ore: ["#2a2a2a", "#3d3d3d"], oreChance: 0.4 },
  granite: { base: ["#9a6a56", "#8a5c4f", "#a8786a", "#7a4e42"] },
  mossy: { base: STONE, ore: ["#4f8a2b", "#3f7a22", "#6cb23d"], oreChance: 0.6 },
  blackstone: { base: ["#2c2730", "#231f27", "#37313c", "#1c181f"] },
  magma: { base: ["#5a2a1a", "#4a1f12", "#6b3620"], ore: ["#ff7a1a", "#ffb04a", "#c43a00"], oreChance: 0.6 },
  packed_ice: { base: ["#8fb8dc", "#7eaad1", "#a1c6e6", "#7099c2"] },
  log: { base: ["#6b5131", "#5a4428", "#7a5e3a", "#4c3920"] },
  leaves: { base: ["#3f8f2a", "#337a22", "#4ca234", "#2a6a1c"] },
};

/** Small seeded PRNG so textures look the same on every visit. */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PX = 8; // pixels per block side in the source texture
const TILE = 4; // blocks per texture tile side, so the pattern repeats less often

/** A TILE×TILE-block texture as a data URL; scale it up with image-rendering: pixelated. */
export function blockTexture(kind: string): string {
  const pal = BLOCKS[kind] ?? BLOCKS.stone;
  const rand = rng(kind);
  const c = document.createElement("canvas");
  c.width = c.height = PX * TILE;
  const g = c.getContext("2d")!;
  const pick = (a: string[]) => a[Math.floor(rand() * a.length)];
  for (let by = 0; by < TILE; by++)
    for (let bx = 0; bx < TILE; bx++) {
      for (let y = 0; y < PX; y++)
        for (let x = 0; x < PX; x++) {
          g.fillStyle = rand() < 0.55 ? pal.base[0] : pick(pal.base);
          g.fillRect(bx * PX + x, by * PX + y, 1, 1);
        }
      // ore flecks: 2–3 small clusters inside some blocks
      if (pal.ore && rand() < (pal.oreChance ?? 0)) {
        const clusters = pal.gem ? 1 : 2 + Math.floor(rand() * 2);
        for (let k = 0; k < clusters; k++) {
          const cx = 1 + Math.floor(rand() * (PX - 3));
          const cy = 1 + Math.floor(rand() * (PX - 3));
          const size = pal.gem ? 3 : 2;
          for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
              if (!pal.gem && rand() < 0.3) continue;
              g.fillStyle = pal.gem && (x + y) % 3 === 0 ? pal.ore[pal.ore.length - 1] : pick(pal.ore);
              g.fillRect(bx * PX + cx + x, by * PX + cy + y, 1, 1);
            }
        }
      }
    }
  return c.toDataURL();
}

/** The grass edge: green top pixels with a ragged edge over dirt, one block tall. */
export function grassTexture(): string {
  const rand = rng("grass-top");
  const c = document.createElement("canvas");
  c.width = PX * TILE;
  c.height = PX;
  const g = c.getContext("2d")!;
  const dirt = BLOCKS.dirt.base;
  const green = ["#5d9e34", "#4f8a2b", "#6cb23d", "#7cc24a"];
  for (let x = 0; x < c.width; x++) {
    const depth = 2 + Math.floor(rand() * 3);
    for (let y = 0; y < PX; y++) {
      g.fillStyle = y < depth ? green[Math.floor(rand() * green.length)] : dirt[Math.floor(rand() * dirt.length)];
      g.fillRect(x, y, 1, 1);
    }
  }
  return c.toDataURL();
}

/** Draws a sprite from rows of palette characters ("." is transparent). */
function sprite(rows: string[], colors: Record<string, string>): string {
  const c = document.createElement("canvas");
  c.width = rows[0].length;
  c.height = rows.length;
  const g = c.getContext("2d")!;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      g.fillStyle = colors[ch];
      g.fillRect(x, y, 1, 1);
    }),
  );
  return c.toDataURL();
}

/** The player: a miner's head with a hard hat and lamp. Original art. */
export function minerHead(): string {
  return sprite(
    [
      "..yyyy..",
      ".yyLLyy.",
      "yyyLLyyy",
      "oooooooo",
      "ssssssss",
      "swkssksw",
      "ssssssss",
      "sshmmhss",
      "ssssssss",
    ],
    { y: "#f2c230", L: "#fff6c4", o: "#b8860b", s: "#e0a37c", w: "#ffffff", k: "#2b1d14", m: "#8a4f3a", h: "#c98a66" },
  );
}

/** A pickaxe, drawn diagonally: handle bottom-left, curved head top-right. */
export function pickaxe(): string {
  return sprite(
    [
      ".....ddddd......",
      "....dcccccdd....",
      ".....ddddcccd...",
      ".........ddccd..",
      "........b.ddcd..",
      ".......bB..dccd.",
      "......bB....dcd.",
      ".....bB.....dcd.",
      "....bB.......dd.",
      "...bB...........",
      "..bB............",
      ".bB.............",
      "bB..............",
    ],
    { d: "#1d6f75", c: "#5decf5", b: "#8a6236", B: "#5a3e1f" },
  );
}

/** The two main colours of a block, for dig particles. */
export function particleColors(kind: string): string[] {
  const pal = BLOCKS[kind] ?? BLOCKS.stone;
  return [...pal.base.slice(0, 3), ...(pal.ore ?? []).slice(0, 2)];
}
