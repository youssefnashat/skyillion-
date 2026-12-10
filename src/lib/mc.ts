/**
 * Minecraft textures the UI uses, served from /public/mc (downloaded by scripts/fetch-icons.ts).
 * Paths are relative to Minecraft's textures folder, without ".png".
 */
import type { BlockKey, OreIcon } from "@/config/expeditions";

export const texUrl = (t: string) => (t.startsWith("/") || t.startsWith("http") ? t : `/mc/${t}.png`);

/** Lift icons: the ore each stop is known for. */
export const ORE_TEX: Record<OreIcon, string> = {
  grass: "block/grass_block_side", gold: "block/gold_ore", coal: "block/coal_ore", lapis: "block/lapis_ore", redstone: "block/redstone_ore",
  emerald: "block/emerald_ore", diamond: "block/diamond_ore", obsidian: "block/obsidian", mithril: "block/prismarine_bricks",
  gemstone: "block/amethyst_block", glacite: "block/packed_ice",
};

/** Scene blocks: the rock and cave walls of each stop, plus the Hub's grass and the scenery. */
export const BLOCK_TEX: Record<BlockKey | "grass" | "leaves", string> = {
  dirt: "block/dirt", grass: "block/grass_block_side", stone: "block/stone", gold_ore: "block/gold_ore", gravel: "block/gravel",
  lapis_ore: "block/lapis_ore", granite: "block/granite", redstone_ore: "block/redstone_ore", mossy: "block/mossy_cobblestone",
  emerald_ore: "block/emerald_ore", diamond_ore: "block/diamond_ore", blackstone: "block/blackstone", obsidian: "block/obsidian",
  mithril: "block/prismarine_bricks", crystal: "block/stone", magma: "block/magma", glacite: "block/blue_ice",
  packed_ice: "block/packed_ice", leaves: "block/azalea_leaves",
};

/** Menu icons. */
export const UI_TEX = {
  pickaxe: "item/diamond_pickaxe", sword: "item/golden_sword", book: "item/book", paper: "item/paper", clock: "item/clock_00",
  skull: "/mc/entity/skeleton/skeleton.png",
};
