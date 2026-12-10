/** Tooltip text (SkyBlock item lore) for answers, tools and menu slots. */
import type { Upgrade } from "@/config/expeditions";
import { ITEM_RARITY_COLORS, TIERS } from "@/config/game";
import { formatPct } from "@/lib/scoring";
import { toolStats } from "@/lib/route";
import type { AnswerView } from "@/lib/types";
import type { Line } from "@/components/McTooltip";

export const C = {
  gold: "#FFAA00",
  yellow: "#FFFF55",
  aqua: "#55FFFF",
  green: "#55FF55",
  pink: "#FF55FF",
  blue: "#5555FF",
  red: "#FF5555",
  gray: "#AAAAAA",
  dark: "#555555",
  white: "#FFFFFF",
};

export const rarityColor = (r: string | null | undefined) => ITEM_RARITY_COLORS[(r ?? "").toUpperCase()] ?? C.white;
export const tierOf = (id: string | undefined) => TIERS.find((t) => t.id === id) ?? TIERS[0];

const KIND_WORD: Record<string, string> = { pet: "PET", mob: "MOB", npc: "NPC", mayor: "MAYOR", mayor_perk: "MAYOR PERK", rune: "RUNE", armor_set: "ARMOR SET" };

/** An answer's tooltip: name in its rarity colour, lore, how it scored, then the bold rarity line. */
export function answerLore(a: AnswerView): Line[] {
  const color = rarityColor(a.rarity);
  const tier = tierOf(a.tier);
  const kindWord = a.kind === "item" ? (a.type ?? "").toUpperCase() : KIND_WORD[a.kind] ?? "";
  const bottom = [a.rarity?.toUpperCase(), kindWord].filter(Boolean).join(" ");
  return [
    [{ t: a.name, c: a.rarity ? color : C.white }],
    ...a.tooltip.slice(0, 3).map((l) => [{ t: l, c: C.gray }]),
    [],
    [{ t: `${tier.label} ANSWER `, c: tier.color, b: true }, { t: `+${a.points} Points`, c: C.gold }],
    [{ t: `${formatPct(a.pct)} of players picked this`, c: C.gray }],
    ...(bottom ? [[], [{ t: bottom, c: a.rarity ? color : C.gray, b: true }]] : []),
  ];
}

/** The tool's tooltip: name, Mining Speed, bold "RARE DRILL". */
export function toolLore(u: Upgrade, note?: string): Line[] {
  const s = toolStats(u.name);
  const color = rarityColor(s.rarity);
  return [
    [{ t: u.name, c: color }],
    ...(s.miningSpeed !== null ? [[{ t: "Mining Speed: ", c: C.gray }, { t: `+${s.miningSpeed}`, c: C.green }]] : []),
    ...(note ? [[], [{ t: note, c: C.gray }]] : []),
    [],
    [{ t: `${s.rarity} ${u.sprite === "drill" ? "DRILL" : "PICKAXE"}`, c: color, b: true }],
  ];
}
