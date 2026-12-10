# Hypixel SkyBlock dataset (built 2026-12-05)

## Sources
- **NotEnoughUpdates-REPO** (GitHub, commit 034bfc5d, 2026-12-03): every item, pet, NPC (with island and coordinates), mob/boss/sea creature (with levels, islands and drops), mayor perks, bestiary, pet stat numbers.
- **SkyHanni-REPO** (GitHub, commit 7f58597, 2026-12-02): sea creatures by water type, with rarity and fishing XP.
- **Fire Sales**: the wiki's "Fire Sales" category (392 items). 391 of them were matched; only Jerry Barn Skin is missing from NEU.
- **Hypixel SkyBlock Wiki** (hypixelskyblock.minecraft.wiki, the community wiki that left Fandom): its "Legacy items", "Unobtainable items", "Admin Only" and "Historical content" categories were used to remove content that is no longer in the game.

## Files
| File | What it holds |
|---|---|
| `weapons.json` | Swords, bows, wands and longswords (dungeon and slayer ones too): rarity, type, stats, abilities, requirements, wiki link, `upgraded_from` |
| `armor_pieces.json` / `armor_sets.json` | Every armor piece, and the pieces grouped into sets with the set bonus |
| `accessories.json` | Talismans, rings, artifacts, relics and hatcessories; `family_base` links upgrade tiers |
| `equipment.json` | Necklaces, cloaks, belts, gloves and bracelets |
| `tools.json` | Pickaxes, drills, axes, hoes, rods and similar |
| `pets.json` | Each pet with its skill, the rarities it comes in, level-100 stats and perks at its highest rarity (numbers filled in) |
| `npcs.json` | Each NPC with its island and x/y/z |
| `mobs.json` | Mobs, bosses, minibosses, sea creatures and event/Garden creatures: mob types, islands, level variants, coins/XP, drops with chances |
| `mobs_by_island_bestiary.json` | The official bestiary grouping of mobs per island |
| `sea_creatures.json` | Sea creatures by water type, with rarity and fishing XP |
| `mayors.json` | Mayors with perks and a `status` field (regular, special, historical, event) |
| `cosmetics.json` | Dyes (hex colour, how you get them, which mob drops them and at what chance), pet skins (and which pet), helmet/item skins (and which item), runes grouped by level with their slot (weapon, armor, tool), barn, greenhouse, minion, backpack and power orb skins, and a `fire_sale_items` list. Every entry has `fire_sale` and `legacy_or_removed` fields |
| `items_all_current.json` | Everything above plus materials, cosmetics, reforge stones, pet items, shards, sacks and the rest, with cleaned lore text |
| `excluded_items.json` | What was removed and why |
| `_summary.json` | Counts per category and NPCs per island |
| `build.py`, `cosmetics.py`, `wiki_excluded.json`, `fire_sales.txt` | Rebuild: `python3 build.py <NEU-REPO> <SkyHanni-REPO> wiki_excluded.json <out>`, then `python3 cosmetics.py <NEU-REPO> wiki_excluded.json fire_sales.txt <out>` |

Each item has a `category` field (weapon, armor, accessory, equipment, tool, pet_item, cosmetic, shard, material_or_misc, …). This is useful for generating Krillion prompts together with `rarity`, `type`, `dungeon`, `stats` and `abilities`.

## Caveats
- **"Still in the game" is best effort.** NEU keeps some removed things, and the wiki's removed/historical categories are not complete. Before launch, cross-check the ids against the official item list at `https://api.hypixel.net/v2/resources/skyblock/items` (no API key needed). Note that this list also contains a few unobtainable items.
- The **Aura** mayor/minister is missing because NEU has no entry for her, and the wiki marks her as historical. **Barry** and **Dante** are kept but marked historical.
- The **Pigman** and **Sea Guardian** mobs were kept even though the wiki tags those pages as historical, because current versions of both exist.
- Stats are base stats taken from NEU lore. Reforges, stars and enrichments are not included.
- The armor set grouping comes from item ids, so a few cosmetic hats show up as one-piece "sets". Filter on `is_full_set` if you only want full sets.
- 23 NPCs have no island in NEU (`island: null`).
- Cosmetics keep legacy fire-sale items (for example Aurora Dye) and flag them with `legacy_or_removed`, because players still own them.
- A dye only counts as `dropped` when NEU lists it in a mob's drop table. Other dyes are labelled "other" (shop, event, crafting or bundle), because NEU doesn't record their source.
