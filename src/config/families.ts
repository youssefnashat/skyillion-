/**
 * Prompt categories ("families", set by the generators in scripts/content/generators.ts), as the
 * admin test menu shows them: a label and a Minecraft texture (under /public/mc).
 */
export const FAMILIES: Record<string, { label: string; tex: string }> = {
  cat_rarity: { label: "Items by category and rarity", tex: "item/bundle" },
  type: { label: "Items by type", tex: "item/diamond_sword" },
  type_rarity: { label: "Items by type and rarity", tex: "item/golden_sword" },
  stat: { label: "Items by stat", tex: "item/experience_bottle" },
  ability: { label: "Items by ability", tex: "item/blaze_powder" },
  req: { label: "Items by requirement", tex: "item/writable_book" },
  dungeon: { label: "Dungeon items", tex: "item/bone" },
  dungeon_rarity: { label: "Dungeon items by rarity", tex: "item/nether_star" },
  slayer: { label: "Slayer drops", tex: "item/rotten_flesh" },
  drops: { label: "Mob drops", tex: "item/emerald" },
  set_rarity: { label: "Armor sets by rarity", tex: "item/iron_chestplate" },
  pet_skill: { label: "Pets by skill", tex: "item/wolf_spawn_egg" },
  pet_rarity: { label: "Pets by rarity", tex: "item/lead" },
  pet_skin: { label: "Pet skins", tex: "item/name_tag" },
  mob_island: { label: "Mobs by island", tex: "item/filled_map" },
  mob_type: { label: "Mobs by type", tex: "item/zombie_spawn_egg" },
  mob_kind: { label: "Mobs by kind", tex: "item/zombie_spawn_egg" },
  sea_creature: { label: "Sea creatures", tex: "item/cod_spawn_egg" },
  npc_island: { label: "NPCs by island", tex: "item/villager_spawn_egg" },
  mayor: { label: "Mayors", tex: "item/compass_00" },
  cosmetic: { label: "Cosmetics", tex: "item/painting" },
  rune: { label: "Runes", tex: "item/enchanted_book" },
  manual: { label: "Hand-written", tex: "item/paper" },
};

export const familyLabel = (f: string) => FAMILIES[f]?.label ?? f.replace(/_/g, " ");
export const familyTex = (f: string) => FAMILIES[f]?.tex ?? "item/paper";
