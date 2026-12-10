/**
 * 16×16 pixel-art icons, drawn here as SVG. Original art: no Minecraft or Hypixel textures.
 * Each icon is rows of palette letters ("." is transparent). Letters in `colors` can be swapped
 * per use, so one pickaxe drawing serves every pickaxe tier.
 */
import type { CSSProperties } from "react";
import type { OreIcon, Upgrade } from "@/config/expeditions";

type Art = { rows: string[]; colors: Record<string, string> };

/** Renders rows of palette letters as crisp SVG rectangles (one per horizontal run). */
export function Pixel({ art, size = 32, className, style, title }: { art: Art; size?: number; className?: string; style?: CSSProperties; title?: string }) {
  const rects: React.ReactElement[] = [];
  art.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let w = 1;
      while (row[x + w] === ch) w++;
      if (ch !== "." && ch !== " " && art.colors[ch]) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={art.colors[ch]} />);
      x += w;
    }
  });
  const w = art.rows[0].length;
  const h = art.rows.length;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      height={(size * h) / w}
      shapeRendering="crispEdges"
      className={className}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {rects}
    </svg>
  );
}

const HANDLE = { b: "#9a6c3c", B: "#6b4a26", o: "#3b2a17" };

export function pickaxeArt(colors: [string, string, string]): Art {
  const [m, l, k] = colors;
  return {
    rows: [
      "................",
      "....kkkkkkk.....",
      "...kllmmmmmkk...",
      "..kmmkkkkkmmmk..",
      "..kk....obkkmmk.",
      ".......obBo.kmk.",
      "......obBo..kmk.",
      ".....obBo....kk.",
      "....obBo........",
      "...obBo.........",
      "..obBo..........",
      ".obBo...........",
      "obBo............",
      "oBo.............",
      ".o..............",
      "................",
    ],
    colors: { m, l, k, ...HANDLE },
  };
}

export function drillArt(colors: [string, string, string]): Art {
  const [m, l, k] = colors;
  return {
    rows: [
      "............kk..",
      "...........klk..",
      "..........klmk..",
      ".........klmmk..",
      "........kmmmk...",
      ".......kmmmkk...",
      "......kgggggk...",
      ".....kgGgggk....",
      "....kgggrggk....",
      "...kggggggk.....",
      "...kgggGgk......",
      "..obBkkkk.......",
      ".obBo...........",
      "obBo............",
      "oBo.............",
      ".o..............",
    ],
    colors: { m, l, k, g: "#7a7f8c", G: "#a9aebb", r: "#FF5555", ...HANDLE },
  };
}

export const toolArt = (u: Upgrade): Art => (u.sprite === "drill" ? drillArt(u.colors) : pickaxeArt(u.colors));

/** A block with ore flecks, for the Lift panel. */
function oreBlock(base: [string, string], ore: [string, string]): Art {
  const rows = Array.from({ length: 16 }, (_, y) =>
    Array.from({ length: 16 }, (_, x) => (x === 0 || y === 0 || x === 15 || y === 15 ? "k" : (x * 7 + y * 13) % 5 === 0 ? "S" : "s")).join(""),
  );
  const spots: [number, number, string][] = [
    [3, 3, "O"], [4, 3, "o"], [3, 4, "o"], [10, 2, "O"], [11, 3, "o"], [11, 2, "o"], [7, 7, "O"], [8, 7, "o"], [8, 8, "o"],
    [7, 8, "o"], [12, 9, "O"], [12, 10, "o"], [13, 10, "o"], [3, 11, "O"], [4, 11, "o"], [4, 12, "o"], [10, 13, "o"], [9, 13, "O"],
  ];
  for (const [x, y, c] of spots) rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1);
  return { rows, colors: { s: base[0], S: base[1], o: ore[0], O: ore[1], k: "#00000055" } };
}

const STONE: [string, string] = ["#7d7d7d", "#6a6a6a"];
const DEEP: [string, string] = ["#4d4d55", "#3c3c42"];

export const ORES: Record<OreIcon, Art> = {
  grass: {
    rows: [
      "kkkkkkkkkkkkkkkk",
      "kgGgggGggggGgggk",
      "kggggggggGgggggk",
      "kgdgGggdgggdgGgk",
      "kdddgdddddgdddgk",
      "kddddddDddddddddk".slice(0, 16),
      "kdDdddddddddDddk",
      "kddddDdddddddddk",
      "kdddddddddDddddk",
      "kddDddddddddddDk",
      "kddddddDdddddddk",
      "kdddddddddddDddk",
      "kdDdddddDddddddk",
      "kdddddddddddddDk",
      "kddddDdddddddddk",
      "kkkkkkkkkkkkkkkk",
    ],
    colors: { g: "#5d9e34", G: "#7cc24a", d: "#866043", D: "#6c4b33", k: "#00000055" },
  },
  gold: oreBlock(STONE, ["#e8b923", "#fff7a8"]),
  coal: oreBlock(["#8a8a8a", "#777"], ["#2a2a2a", "#4a4a4a"]),
  lapis: oreBlock(STONE, ["#2b54c7", "#8fb0ff"]),
  redstone: oreBlock(STONE, ["#c41616", "#ff6a5a"]),
  emerald: oreBlock(STONE, ["#17b34a", "#a6ffc8"]),
  diamond: oreBlock(STONE, ["#2aa9b0", "#c9fbff"]),
  obsidian: oreBlock(["#1b1426", "#251b35"], ["#3b2a56", "#6a4a9a"]),
  mithril: oreBlock(["#5b6a73", "#4f5c64"], ["#3a9e95", "#9ef0e6"]),
  gemstone: oreBlock(DEEP, ["#b46be0", "#ffb0ff"]),
  glacite: oreBlock(["#a9cfe6", "#86b3d1"], ["#e9f7ff", "#ffffff"]),
};

export const SKULL: Art = {
  rows: [
    "................",
    "....kkkkkkkk....",
    "...kwwwwwwwwk...",
    "..kwwwwwwwwwwk..",
    "..kwwwwwwwwwgk..",
    "..kwkkkwwkkkwk..",
    "..kwkkkwwkkkgk..",
    "..kwkkkwwkkkwk..",
    "..kwwwwkkwwwgk..",
    "...kwwwkkwwwk...",
    "....kwwwwwwk....",
    "....kwkwkwkk....",
    "....kwkwkwkk....",
    ".....kkkkkk.....",
    "................",
    "................",
  ],
  colors: { k: "#2a2a2a", w: "#e8e6dc", g: "#b9b6a8" },
};

export const SWORD: Art = {
  rows: [
    "............kkk.",
    "...........kwlk.",
    "..........kwlk..",
    ".........kwlk...",
    "........kwlk....",
    ".......kwlk.....",
    "......kwlk......",
    "..kk.kwlk.......",
    "..kgkwlk........",
    "...kgwk.........",
    "...kbgk.........",
    "..kbkkgk........",
    ".kbk..kgk.......",
    "kgk....kk.......",
    "kk..............",
    "................",
  ],
  colors: { k: "#1f1f1f", w: "#ffffff", l: "#c8d0d8", g: "#c9a018", b: "#6b4a26" },
};

export const BOOK: Art = {
  rows: [
    "................",
    "...kkkkkkkkkk...",
    "..krrrrrrrrrrk..",
    "..krRRRRRRRRrk..",
    "..krRggggggRrk..",
    "..krRRRRRRRRrk..",
    "..krrrrrrrrrrk..",
    "..krrrrrrrrrrk..",
    "..krrrrrrrrrrk..",
    "..krrrrrrrrrrk..",
    "..krrrrrrrrrrk..",
    "..kwwwwwwwwwwk..",
    "..kpppppppppppk.".slice(0, 16),
    "...kkkkkkkkkkk..",
    "................",
    "................",
  ],
  colors: { k: "#3b1f12", r: "#8a3a1f", R: "#a8502c", g: "#ffd34d", w: "#f2ecd8", p: "#d8cfb4" },
};

export const PAPER: Art = {
  rows: [
    "................",
    "...kkkkkkkkk....",
    "...kwwwwwwwwk...",
    "...kwgggggwwwk..",
    "...kwwwwwwwwwk..",
    "...kwggggggwwk..",
    "...kwwwwwwwwwk..",
    "...kwgggggwwwk..",
    "...kwwwwwwwwwk..",
    "...kwggggggwwk..",
    "...kwwwwwwwwwk..",
    "...kwgggwwwwwk..",
    "...kwwwwwwwwwk..",
    "...kkkkkkkkkkk..",
    "................",
    "................",
  ],
  colors: { k: "#6a6250", w: "#f4efe0", g: "#a9a28a" },
};

export const CLOCK: Art = {
  rows: [
    "................",
    ".....kkkkkk.....",
    "...kkggggggkk...",
    "..kgglllllyggk..",
    "..kglllkllllgk..",
    ".kgllllkllllygk.",
    ".kglllllkllllgk.",
    ".kgllllllkkkkgk.",
    ".kgylllllllllgk.",
    ".kglllllllllygk.",
    "..kglllllllllgk.".slice(0, 16),
    "..kgglyllllggk..",
    "...kkggggggkk...",
    ".....kkkkkk.....",
    "................",
    "................",
  ],
  colors: { k: "#5a4410", g: "#e8b923", l: "#fff6d0", y: "#c9a018" },
};

/* ---- answer icons (the hotbar): picked by the answer's kind and item type; `r` is the rarity colour */

const ARMOR = { k: "#1f1f1f", m: "#a9aebb", M: "#7a7f8c" };

const ANSWER_ART: Record<string, Art> = {
  helmet: {
    rows: [
      "................", "................", "................",
      "...kkkkkkkkkk...", "..kmmmmmmmmmmk..", "..kmrrrrrrrrmk..", "..kmmmmmmmmmMk..", "..kmMk....kmMk..",
      "..kmMk....kmMk..", "..kkkk....kkkk..", "................", "................", "................",
      "................", "................", "................",
    ],
    colors: { ...ARMOR, r: "#fff" },
  },
  chestplate: {
    rows: [
      "................", "..kkkk....kkkk..", ".kmmMkkkkkkMmmk.", ".kmmmmmmmmmmmmk.", ".kmmmmrrrrmmmmk.", ".kkkmmmmmmmmkkk.",
      "...kmmmmmmmmk...", "...kmmrrrrmmk...", "...kmmmmmmmMk...", "...kmmmmmmmMk...", "...kmmmmmmmMk...", "...kkkkkkkkkk...",
      "................", "................", "................", "................",
    ],
    colors: { ...ARMOR, r: "#fff" },
  },
  leggings: {
    rows: [
      "................", "...kkkkkkkkkk...", "...krrrrrrrrk...", "...kmmmmmmmMk...", "...kmmmkkmmMk...", "...kmmMkkmmMk...",
      "...kmmMkkmmMk...", "...kmmMkkmmMk...", "...kmmMkkmmMk...", "...kmmMkkmmMk...", "...kmmMkkmmMk...", "...kkkkkkkkkk...",
      "................", "................", "................", "................",
    ],
    colors: { ...ARMOR, r: "#fff" },
  },
  boots: {
    rows: [
      "................", "................", "................", "................", "................", "...kkkk..kkkk...",
      "...kmMk..kmMk...", "...kmMk..kmMk...", "...krrk..krrk...", "..kmmMk..kmmMk..", ".kmmmMk..kmmmMk.", ".kkkkkk..kkkkkk.",
      "................", "................", "................", "................",
    ],
    colors: { ...ARMOR, r: "#fff" },
  },
  bow: {
    rows: [
      "......kkkk......", ".....kbBk.w.....", "....kbk...w.....", "...kbk....w.....", "...kbk.....w....", "..kbk......w....",
      "..kbk.......w...", "..kgk.......w...", "..kgk.......w...", "..kbk.......w...", "..kbk......w....", "...kbk.....w....",
      "...kbk....w.....", "....kbk...w.....", ".....kbBk.w.....", "......kkkk......",
    ],
    colors: { k: "#2a1a0c", b: "#9a6c3c", B: "#6b4a26", g: "#c9a018", w: "#e8e8e8" },
  },
  ring: {
    rows: [
      "................", "................", "......krrk......", ".....krRRrk.....", "......krrk......", "....kkkggkkk....",
      "...kggkkkkggk...", "..kgkk....kkgk..", "..kgk......kgk..", "..kgk......kgk..", "..kgkk....kkgk..", "...kggkkkkggk...",
      "....kkkggkkk....", "......kkkk......", "................", "................",
    ],
    colors: { k: "#3a2a08", g: "#e8b923", r: "#fff", R: "#ffffffaa" },
  },
  wand: {
    rows: [
      "...........kkk..", "..........krRrk.", "..........kRwRk.", "..........krRrk.", ".........kbkkk..", "........kbk.....",
      ".......kbk......", "......kbk.......", ".....kbk........", "....kbk.........", "...kbk..........", "..kbk...........",
      ".kbk............", ".kk.............", "................", "................",
    ],
    colors: { k: "#1f1f1f", b: "#9a6c3c", r: "#fff", R: "#ffffffaa", w: "#ffffff" },
  },
  rod: {
    rows: [
      "...........kk...", "..........kbk...", ".........kbk.w..", "........kbk..w..", ".......kbk...w..", "......kbk....w..",
      ".....kbk.....w..", "....kbk......w..", "...kbk.......w..", "..kbk.......krk.", ".kbk........kgk.", "kbk..........k..",
      "kk..............", "................", "................", "................",
    ],
    colors: { k: "#1f1f1f", b: "#9a6c3c", w: "#cfcfcf", r: "#fff", g: "#aaaaaa" },
  },
  pet: {
    rows: [
      "................", "...kk......kk...", "..kook....kook..", "..kooookkoooook.", "..koooooooooook.", "..kowkoooookwok.",
      "..kokkoooookkok.", "..koooookkooook.", "..koooorrooooook".slice(0, 16), "...koooooooook..", "....kkkkkkkkk...", "................",
      "................", "................", "................", "................",
    ],
    colors: { k: "#3a2410", o: "#e3a34b", w: "#ffffff", r: "#fff" },
  },
  mob: {
    rows: [
      "................", "...kkkkkkkkkk...", "...kggggggggk...", "...kgGgggggGk...", "...kggggggggk...", "...kgkkggkkgk...",
      "...kgkrggkrgk...", "...kggggggggk...", "...kgggkkgggk...", "...kggkggkggk...", "...kGgggggggk...", "...kkkkkkkkkk...",
      "................", "................", "................", "................",
    ],
    colors: { k: "#1a2a14", g: "#5d8f4a", G: "#4a7a3a", r: "#FF5555" },
  },
  npc: {
    rows: [
      "................", "...kkkkkkkkkk...", "...khhhhhhhhk...", "...khhhhhhhhk...", "...kssssssssk...", "...kswkssswksk..".slice(0, 16),
      "...ksssssssk....".replace("k....", "sk..."), "...ksssnnsssk...", "...ksssnnsssk...", "...kssmmmmssk...", "...kssssssssk...", "...kkkkkkkkkk...",
      "....krrrrrrk....", "................", "................", "................",
    ],
    colors: { k: "#2a1a10", h: "#5a3a1a", s: "#d9a07a", w: "#ffffff", n: "#b8805a", m: "#8a4f3a", r: "#fff" },
  },
  mayor: {
    rows: [
      "................", "................", "..k...k..k...k..", "..kgk.kgkkgk.kgk".slice(0, 16), "..kggkggggggkggk".slice(0, 16), "..kggggggggggggk".slice(0, 16),
      "..kgrggggggrggk.", "..kggggrrggggk..", "..kggggggggggk..", "..kkkkkkkkkkkk..", "................", "................",
      "................", "................", "................", "................",
    ],
    colors: { k: "#5a4410", g: "#e8b923", r: "#fff" },
  },
  perk: {
    rows: [
      "................", ".......kk.......", "......kyyk......", "......kyyk......", ".kkkkkkyykkkkkk.", ".kyyyyyyyyyyyyk.",
      "..kyyyywyyyyyk..", "...kyyyyyyyyk...", "....kyyyyyyk....", "...kyyykkyyyk...", "...kyyk..kyyk...", "..kyyk....kyyk..",
      "..kkk......kkk..", "................", "................", "................",
    ],
    colors: { k: "#5a4410", y: "#ffd34d", w: "#ffffff" },
  },
  rune: {
    rows: [
      "................", ".....kkkkkk.....", "...kkrrrrrrkk...", "..krrkkkkkkrrk..", "..krk.wwww.krk..", ".krk.w....w.krk.",
      ".krk.w.ww.w.krk.", ".krk.w.ww.w.krk.", ".krk.w....w.krk.", "..krk.wwww.krk..", "..krrkkkkkkrrk..", "...kkrrrrrrkk...",
      ".....kkkkkk.....", "................", "................", "................",
    ],
    colors: { k: "#1f1f1f", r: "#fff", w: "#ffffff" },
  },
  gem: {
    rows: [
      "................", "................", ".....kkkkkk.....", "....krrwrrrk....", "...krrwrrrrrk...", "..krrrrrrrrrrk..",
      "..kkkkkkkkkkkk..", "...krrrrrrrrk...", "....krrrrrrk....", ".....krrrrk.....", "......krrk......", ".......kk.......",
      "................", "................", "................", "................",
    ],
    colors: { k: "#1f1f1f", r: "#fff", w: "#ffffffcc" },
  },
};

/** Which icon an answer gets: by kind, then by item type ("HELMET", "BOW"…). */
export function answerIconKey(kind: string, type: string | null): string {
  if (kind === "pet") return "pet";
  if (kind === "mob") return "mob";
  if (kind === "npc") return "npc";
  if (kind === "mayor") return "mayor";
  if (kind === "mayor_perk") return "perk";
  if (kind === "rune") return "rune";
  if (kind === "armor_set") return "chestplate";
  const t = (type ?? "").toUpperCase();
  if (/HELMET|HAT|MASK|HEAD/.test(t)) return "helmet";
  if (/CHESTPLATE|CLOAK|BELT|NECKLACE|GLOVES|BRACELET/.test(t)) return /CHESTPLATE/.test(t) ? "chestplate" : "ring";
  if (/LEGGINGS/.test(t)) return "leggings";
  if (/BOOTS/.test(t)) return "boots";
  if (/BOW/.test(t)) return "bow";
  if (/SWORD|LONGSWORD|DAGGER|KATANA/.test(t)) return "sword";
  if (/WAND|STAFF|SCEPTRE/.test(t)) return "wand";
  if (/ROD/.test(t)) return "rod";
  if (/PICKAXE|DRILL|GAUNTLET|SHOVEL|AXE|HOE/.test(t)) return "pickaxe";
  if (/ACCESSORY|TALISMAN|RING|ARTIFACT|RELIC/.test(t)) return "ring";
  return "gem";
}

/** The art for an answer, with its rarity colour as the accent. */
export function answerArt(kind: string, type: string | null, accent: string): Art {
  const key = answerIconKey(kind, type);
  if (key === "sword") return SWORD;
  if (key === "pickaxe") return pickaxeArt(["#a9aebb", "#ffffff", "#5a5f6c"]);
  const art = ANSWER_ART[key];
  return { rows: art.rows, colors: { ...art.colors, r: accent } };
}

/** The player: a miner's head with a yellow hard hat and lamp. */
export const MINER_HEAD: Art = {
  rows: [
    "..yyyyyy..",
    ".yyyLLyyy.",
    "yyyyLLyyyy",
    "oooooooooo",
    "ssssssssss",
    "sswkssswks",
    "ssssssssss",
    "sssshhssss",
    "sssmmmmsss",
    "ssssssssss",
  ],
  colors: { y: "#FFD34D", L: "#fff6c4", o: "#b8860b", s: "#e0a37c", w: "#ffffff", k: "#2b1d14", m: "#8a4f3a", h: "#c98a66" },
};
