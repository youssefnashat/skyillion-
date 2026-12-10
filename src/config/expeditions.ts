/**
 * Expeditions: the routes a dig can take, and the item that upgrades along the way.
 * Everything about the look of a dig lives here. Purely visual: nothing here changes questions or scoring.
 *
 * Depth is in blocks (1 point = 1 block, GAME.blocksPerPoint). Max per dig = 5 prompts × 100 = 500.
 * Tool stats are not typed here: `npm run content` reads them from data/tools.json into
 * src/config/route-data.json, and fails if a tool below isn't in the data.
 */

/** Wall/floor textures, keyed into BLOCKS in src/lib/pixel.ts. */
export type BlockKey =
  | "dirt" | "stone" | "gold_ore" | "gravel" | "lapis_ore" | "granite" | "redstone_ore" | "mossy" | "emerald_ore"
  | "diamond_ore" | "blackstone" | "obsidian" | "mithril" | "crystal" | "magma" | "glacite" | "packed_ice";

/** Scenery drawn in a stop's cave (see DigScene). */
export type Feature =
  | "clouds" | "stalactites" | "dripstone" | "redstone_blocks" | "leaves" | "mushrooms" | "pillars"
  | "lava" | "titanium" | "crystals" | "magma_pools" | "corpses" | "icicles" | "scatha";

/** 16×16 pixel icons, drawn in src/lib/icons.tsx. */
export type OreIcon = "grass" | "gold" | "coal" | "lapis" | "redstone" | "emerald" | "diamond" | "obsidian" | "mithril" | "gemstone" | "glacite";

export interface RouteStop {
  id: string;
  /** Islands group floors: the Lift lists one island's floors, the phone strip has one segment per island. */
  island: string;
  name: string;
  /** Block depth where this stop starts. */
  depth: number;
  look: {
    /** Rock above and below the cave. */
    rock: BlockKey;
    /** The cave's back wall. */
    wall: BlockKey;
    /** Darkening of the back wall, 0–1. */
    shade: number;
    /** Light colour washed over the cave (torchlight, lava glow…). */
    light: string;
    features: Feature[];
  };
  /** Icon in the Lift panel. */
  ore: OreIcon;
  /** Colour for this stop's name and its island's segment in the phone strip. */
  color: string;
}

export interface Upgrade {
  /** Depth at which it's handed over. */
  depth: number;
  /** Name in data/tools.json (or, later, data/weapons.json). */
  name: string;
  /** How it's drawn (src/lib/icons.tsx). */
  sprite: "pickaxe" | "drill";
  /** Head colours for the sprite. */
  colors: [string, string, string];
}

export interface Expedition {
  id: string;
  name: string;
  icon: "pickaxe" | "skull" | "sword";
  status: "open" | "soon";
  description: string;
  /** "PICKAXE UPGRADED!" or, later, "WEAPON UPGRADED!". */
  upgradeWord: string;
  route: RouteStop[];
  upgrades: Upgrade[];
  /** For locked expeditions: the stops it will have, shown in its tooltip. */
  outline?: string[];
}

/** Max depth of a dig: prompts × 100 points × 1 block per point. */
export const MAX_DEPTH = 500;

export const MINING_ROUTE: RouteStop[] = [
  {
    id: "hub", island: "Hub", name: "Hub", depth: 0, ore: "grass", color: "#55FF55",
    look: { rock: "dirt", wall: "dirt", shade: 0, light: "#00000000", features: ["clouds"] },
  },
  {
    id: "gold_mine", island: "Gold Mine", name: "Gold Mine", depth: 25, ore: "gold", color: "#FFAA00",
    look: { rock: "stone", wall: "gold_ore", shade: 0.35, light: "#ffb54d33", features: [] },
  },
  {
    id: "dc_gunpowder", island: "Deep Caverns", name: "Gunpowder Mines", depth: 60, ore: "coal", color: "#AAAAAA",
    look: { rock: "stone", wall: "gravel", shade: 0.45, light: "#ffb54d1a", features: [] },
  },
  {
    id: "dc_lapis", island: "Deep Caverns", name: "Lapis Quarry", depth: 70, ore: "lapis", color: "#5555FF",
    look: { rock: "lapis_ore", wall: "lapis_ore", shade: 0.4, light: "#7a4dff22", features: ["stalactites"] },
  },
  {
    id: "dc_pigmen", island: "Deep Caverns", name: "Pigmen's Den", depth: 78, ore: "redstone", color: "#FF5555",
    look: { rock: "granite", wall: "granite", shade: 0.3, light: "#ff3b3b14", features: ["dripstone", "redstone_blocks"] },
  },
  {
    id: "dc_slime", island: "Deep Caverns", name: "Slimehill", depth: 90, ore: "emerald", color: "#55FF55",
    look: { rock: "mossy", wall: "emerald_ore", shade: 0.4, light: "#3cff7a14", features: ["leaves", "mushrooms"] },
  },
  {
    id: "dc_diamond", island: "Deep Caverns", name: "Diamond Reserve", depth: 100, ore: "diamond", color: "#55FFFF",
    look: { rock: "stone", wall: "diamond_ore", shade: 0.4, light: "#5decf514", features: [] },
  },
  {
    id: "dc_obsidian", island: "Deep Caverns", name: "Obsidian Sanctuary", depth: 110, ore: "obsidian", color: "#AA00AA",
    look: { rock: "obsidian", wall: "blackstone", shade: 0.35, light: "#ff6a0026", features: ["pillars", "lava"] },
  },
  {
    id: "dwarven", island: "Dwarven Mines", name: "Dwarven Mines", depth: 120, ore: "mithril", color: "#55FFFF",
    look: { rock: "stone", wall: "mithril", shade: 0.3, light: "#5fd3c814", features: ["titanium"] },
  },
  {
    id: "crystal", island: "Crystal Hollows", name: "Crystal Hollows", depth: 220, ore: "gemstone", color: "#FF55FF",
    look: { rock: "crystal", wall: "crystal", shade: 0.45, light: "#ff7a1a22", features: ["crystals", "magma_pools", "scatha"] },
  },
  {
    id: "glacite", island: "Glacite Mineshafts", name: "Glacite Mineshafts", depth: 340, ore: "glacite", color: "#55FFFF",
    look: { rock: "packed_ice", wall: "glacite", shade: 0.25, light: "#bfe8ff1a", features: ["icicles", "corpses"] },
  },
];

export const MINING_TOOLS: Upgrade[] = [
  { depth: 0, name: "Rookie Pickaxe", sprite: "pickaxe", colors: ["#9a9a9a", "#c8c8c8", "#6a6a6a"] },
  { depth: 70, name: "Lapis Pickaxe", sprite: "pickaxe", colors: ["#2f5fd0", "#6f95ff", "#1c3a96"] },
  { depth: 120, name: "Mithril Pickaxe", sprite: "pickaxe", colors: ["#3fb5aa", "#9ef0e6", "#2a7a73"] },
  { depth: 150, name: "Mithril Drill SX-R226", sprite: "drill", colors: ["#3fb5aa", "#9ef0e6", "#2a7a73"] },
  { depth: 220, name: "Titanium Drill DR-X355", sprite: "drill", colors: ["#c9ccd6", "#ffffff", "#8a8e9c"] },
  { depth: 280, name: "Titanium Drill DR-X655", sprite: "drill", colors: ["#e8b923", "#fff1a0", "#a87c12"] },
  { depth: 340, name: "Divan's Drill", sprite: "drill", colors: ["#e8b923", "#5decf5", "#a87c12"] },
];

export const EXPEDITIONS: Expedition[] = [
  {
    id: "mining",
    name: "Mining Expedition",
    icon: "pickaxe",
    status: "open",
    description: "Dig from the Hub down to the Glacite Mineshafts.",
    upgradeWord: "PICKAXE",
    route: MINING_ROUTE,
    upgrades: MINING_TOOLS,
  },
  {
    id: "dungeon",
    name: "Dungeon Delve",
    icon: "skull",
    status: "soon",
    description: "Descend the Catacombs floor by floor. Your weapon upgrades instead of your drill.",
    upgradeWord: "WEAPON",
    route: [],
    upgrades: [],
    outline: ["Entrance", "F1 Bonzo", "F2 Scarf", "F3 The Professor", "F4 Thorn", "F5 Livid", "F6 Sadan", "F7 Necron"],
  },
  {
    id: "slayer",
    name: "Slayer Hunt",
    icon: "sword",
    status: "soon",
    description: "Clear mobs on the way down. Each tier unlocks the next slayer boss.",
    upgradeWord: "WEAPON",
    route: [],
    upgrades: [],
    outline: ["Revenant Horror", "Tarantula Broodfather", "Sven Packmaster", "Voidgloom Seraph", "Inferno Demonlord", "Riftstalker Bloodfiend"],
  },
];

/** Day 1 of the daily dig, for the dig number on the scoreboard ("dig12"). */
export const FIRST_DAILY_DAY = "2026-11-28";

/**
 * The miner's head: one of these players' skins, picked at random for each dig. Skin URLs from
 * Mojang's profile API (sessionserver.mojang.com), looked up 2026-12-09; a player who changes their
 * skin keeps the old one here until this list is updated.
 */
export const MINER_SKINS: { player: string; skin: string }[] = [
  { player: "MashClash", skin: "https://textures.minecraft.net/texture/93e5bccfd192efabe20f573623d4ccdf4d857e19995c732d81e78749209149de" },
  { player: "Hypixel", skin: "https://textures.minecraft.net/texture/247c058845f3b6d0348aae56b6aa1a61c469d84cbaba048164050a1d335d6ea0" },
  { player: "Technoblade", skin: "https://textures.minecraft.net/texture/8c907a7f4f0c3a6c9c9b79348f7bf1993695b6d2eae2fab704a1a4d9b8288cbe" },
  { player: "SpekCz", skin: "https://textures.minecraft.net/texture/212974c8a951e6f08655f66e6fdf0b19020d2a9c24711585acc24241893b583d" },
  { player: "PichuXYZ", skin: "https://textures.minecraft.net/texture/217e79e248f743bc01a8974cd18e9c9439e54b478ee8a67b25b082fd00ce28f7" },
];
