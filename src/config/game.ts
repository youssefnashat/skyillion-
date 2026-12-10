/**
 * Skyillion game rules: the ONE place to tune the game.
 * Read by the Next.js app and by the data loader (scripts/).
 */

export const GAME = {
  /** Prompts in one dig (daily and practice). */
  promptsPerDig: 5,
  /** Seconds per prompt. Running out of time scores 0. */
  secondsPerPrompt: 25,
  /** A prompt must have at least this many valid answers to be generated. */
  minAnswersPerPrompt: 8,
  /** Generated prompts with more answers than this are skipped (too vague, e.g. "Name a material"). */
  maxAnswersPerPrompt: 400,
  /** Blocks dug per point scored. */
  blocksPerPoint: 1,
  /** After an answer, the next prompt opens this long after the dig animation ends (ms). Misses wait a bit longer. */
  advanceDelayMs: 1200,
} as const;

/** SkyBlock rarity tiers. Checked top to bottom; the first tier whose minRatio the answer meets wins.
 *  ratio = (picks for this answer / total picks for the prompt) × (number of valid answers). */
export const TIERS = [
  { id: "COMMON", label: "COMMON", minRatio: 2, points: 10, color: "#FFFFFF" },
  { id: "UNCOMMON", label: "UNCOMMON", minRatio: 1, points: 25, color: "#55FF55" },
  { id: "RARE", label: "RARE", minRatio: 0.5, points: 45, color: "#5555FF" },
  { id: "EPIC", label: "EPIC", minRatio: 0.25, points: 65, color: "#AA00AA" },
  { id: "LEGENDARY", label: "LEGENDARY", minRatio: 0.1, points: 85, color: "#FFAA00" },
  { id: "MYTHIC", label: "MYTHIC", minRatio: 0, points: 100, color: "#FF55FF" },
] as const;

/** In-game item rarity colours (for item names and tooltips, not for scoring tiers). */
export const ITEM_RARITY_COLORS: Record<string, string> = {
  COMMON: "#FFFFFF",
  UNCOMMON: "#55FF55",
  RARE: "#5555FF",
  EPIC: "#AA00AA",
  LEGENDARY: "#FFAA00",
  MYTHIC: "#FF55FF",
  DIVINE: "#55FFFF",
  SPECIAL: "#FF5555",
  "VERY SPECIAL": "#FF5555",
  ULTIMATE: "#AA0000",
};

/**
 * Cold start: starting ("seed") picks per answer before real players exist.
 * 1. Each answer gets a weight from data signals:
 *      weight = rarityWeight × fame × progression × endgame × kindWeight
 *      fame        = 1 + mentionFactor × log2(1 + mentions)   (times its name is referenced elsewhere in the data)
 *      progression = 1 + earlyGameBonus × (1 − p)             (p = 0..1 from requirements; early items are owned by more players)
 *      endgame     = endgameBonus for famous late-game gear (F6/F7/Master Mode, slayer 5+, Kuudra Burning+), else 1
 * 2. Answers are ranked by weight. The answer at rank quantile q (0 = most likely) gets
 *      seed = seedPicksPerAnswer × A × e^(−skew × q)      (A normalises the curve so the average ratio is 1)
 *    With skew 5 every prompt starts at ≈18% Common, 14% Uncommon, 14% Rare, 14% Epic, 18% Legendary, 22% Mythic.
 * Real picks are added on top, so once a prompt has ~seedPicksPerAnswer × answers real plays, real data dominates.
 */
export const COLD_START = {
  seedPicksPerAnswer: 2,
  skew: 5,
  mentionFactor: 0.6,
  earlyGameBonus: 0.4,
  endgameBonus: 1.5,
  rarityWeight: {
    COMMON: 1.5,
    UNCOMMON: 1.35,
    RARE: 1.2,
    EPIC: 1.05,
    LEGENDARY: 1.0,
    MYTHIC: 0.9,
    DIVINE: 0.8,
    SPECIAL: 0.7,
    "VERY SPECIAL": 0.6,
    ULTIMATE: 0.8,
  } as Record<string, number>,
  kindWeight: {
    boss: 1.5,
    miniboss: 1.2,
    mob: 1.0,
    "sea creature": 1.0,
    "event/garden creature": 0.9,
    "regular candidate": 1.3,
    special: 1.0,
  } as Record<string, number>,
};

/** Matching / autocorrect. Max Levenshtein edits by length of the normalised input. */
export const MATCHING = {
  maxEdits: [
    { maxLen: 4, edits: 0 },
    { maxLen: 8, edits: 1 },
    { maxLen: Infinity, edits: 2 },
  ],
};

/** Anti-abuse. */
export const ABUSE = {
  /** Picks submitted faster than this after the prompt was shown aren't counted (still scored). */
  minAnswerMs: 700,
  /** Max guesses per player ID per minute, and per IP per minute. Wrong guesses count too. */
  perPlayerPerMinute: 60,
  perIpPerMinute: 180,
};

/**
 * The dig: SkyBlock's mining islands, top to bottom. Purely visual (never affects questions).
 * `depth` = blocks dug needed to reach the layer. Max score per dig is promptsPerDig × 100 = 500 blocks.
 * `island` groups sub-layers so the banner says "You broke into the Deep Caverns!" once.
 */
export const DIG_LAYERS = [
  { id: "hub", island: "Hub", name: "Hub", depth: 0, sky: "#7EC8F2", block: "grass" },
  { id: "gold_mine", island: "Gold Mine", name: "Gold Mine", depth: 25, sky: "#6B5A2E", block: "gold_ore" },
  { id: "dc_gunpowder", island: "Deep Caverns", name: "Gunpowder Mines", depth: 60, sky: "#3D3D3D", block: "stone" },
  { id: "dc_lapis", island: "Deep Caverns", name: "Lapis Quarry", depth: 85, sky: "#1E3270", block: "lapis_ore" },
  { id: "dc_pigmen", island: "Deep Caverns", name: "Pigmen's Den", depth: 110, sky: "#5A1A1A", block: "redstone_ore" },
  { id: "dc_slime", island: "Deep Caverns", name: "Slime Hill", depth: 135, sky: "#1F4D2A", block: "emerald_ore" },
  { id: "dc_diamond", island: "Deep Caverns", name: "Diamond Reserve", depth: 160, sky: "#1B4D52", block: "diamond_ore" },
  { id: "dc_obsidian", island: "Deep Caverns", name: "Obsidian Sanctuary", depth: 185, sky: "#1A1026", block: "obsidian" },
  { id: "dm_upper", island: "Dwarven Mines", name: "Upper Mines", depth: 210, sky: "#3B4048", block: "mithril" },
  { id: "dm_mist", island: "Dwarven Mines", name: "The Mist", depth: 260, sky: "#5C6670", block: "mithril" },
  { id: "ch_jungle", island: "Crystal Hollows", name: "Jungle", depth: 290, sky: "#1C3B1A", block: "amethyst" },
  { id: "ch_mithril", island: "Crystal Hollows", name: "Mithril Deposits", depth: 310, sky: "#2A4A4A", block: "jade" },
  { id: "ch_goblin", island: "Crystal Hollows", name: "Goblin Holdout", depth: 330, sky: "#4A3A1A", block: "amber" },
  { id: "ch_precursor", island: "Crystal Hollows", name: "Precursor Remnants", depth: 350, sky: "#2A2F4A", block: "sapphire" },
  { id: "ch_nucleus", island: "Crystal Hollows", name: "Crystal Nucleus", depth: 370, sky: "#3A1F4A", block: "crystal" },
  { id: "ch_magma", island: "Crystal Hollows", name: "Magma Fields", depth: 395, sky: "#4A1A0A", block: "topaz" },
  { id: "gt_icewall", island: "Glacite Tunnels", name: "Great Ice Wall", depth: 420, sky: "#5A7A99", block: "glacite" },
  { id: "gt_tunnels", island: "Glacite Tunnels", name: "Glacite Tunnels", depth: 435, sky: "#3F6A8A", block: "glacite" },
  { id: "gt_lake", island: "Glacite Tunnels", name: "Great Glacite Lake", depth: 455, sky: "#2A4F70", block: "glacite" },
  { id: "gm_mineshafts", island: "Glacite Mineshafts", name: "Glacite Mineshafts", depth: 475, sky: "#1A2F45", block: "umber" },
] as const;

export type TierId = (typeof TIERS)[number]["id"];
export type DigLayer = (typeof DIG_LAYERS)[number];
