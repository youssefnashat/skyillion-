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
 *                      + wikiFactor × log2(1 + wikiLinks)     (wiki articles linking to it, from data/popularity.json)
 *                      + auctionFactor × log2(1 + listings)   (live auction-house listings, from data/popularity.json)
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
  wikiFactor: 0.25, // wiki link counts are noisy (navigation boxes inflate some pages), so they count for less
  auctionFactor: 0.5,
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
  /** More generous budget against the current prompt's own answers (autocorrect toward a valid answer). */
  answerEdits: [
    { maxLen: 3, edits: 0 },
    { maxLen: 5, edits: 1 },
    { maxLen: 9, edits: 2 },
    { maxLen: Infinity, edits: 3 },
  ],
  /** Shortest input that can be matched as part or start of a longer name. */
  minPartialLength: 4,
  /** The start of a name counts if it covers at least this share of it ("terminat" is 80% of "terminator"). */
  minPrefixCover: 0.5,
};

/** Anti-abuse. */
export const ABUSE = {
  /** Picks submitted faster than this after the prompt was shown aren't counted (still scored). */
  minAnswerMs: 700,
  /** Max guesses per player ID per minute, and per IP per minute. Wrong guesses count too. */
  perPlayerPerMinute: 60,
  perIpPerMinute: 180,
  /** Max live "Matches: …" lookups per player per minute (sent as they type, after a short pause). */
  previewsPerMinute: 240,
};

// The dig route (islands, floors, tools) lives in src/config/expeditions.ts.

export type TierId = (typeof TIERS)[number]["id"];
