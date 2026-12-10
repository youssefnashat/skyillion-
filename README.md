# Skyillion

A daily Hypixel SkyBlock trivia game in the style of Krillion. Every prompt has many right answers; rarer answers score more, and your score digs you down through SkyBlock's mining islands.

*Skyillion is a fan project. Not affiliated with Hypixel, Mojang or Microsoft.*

## Stack

- **Next.js** (App Router, TypeScript) for the game, the admin page and the API routes. Pick counting, rate limits and the one-pick-per-day rule run server-side so players can't fake them.
- **Supabase** (Postgres) for prompts, answers, pick counts, players and stats. The browser never talks to the database directly; all access goes through Next.js with the service-role key.
- **Vercel** for hosting. Free tiers of Supabase and Vercel cover a fan game (Vercel Hobby is for non-commercial use).

## Project layout

| Path | What |
|---|---|
| `data/` | The SkyBlock dataset (see `data/README.md`). All game content comes from here. |
| `src/config/game.ts` | **All game rules**: prompts per dig, timer, tiers and points, cold-start settings, matching, anti-abuse, island depths. |
| `scripts/build-content.ts` | `data/` → `generated/content.json` (answers, prompts, starting picks, aliases, islands). |
| `scripts/load-db.ts` | `generated/content.json` → Supabase. Safe to re-run. |
| `scripts/content/` | Entity building, prompt generators, cold-start signals, slang list, island rows. |
| `supabase/migrations/` | Database schema. |

## Setup

1. `npm install`
2. Create a free Supabase project. In **SQL Editor**, run every file in `supabase/migrations/` in order (`0001_init.sql`, `0002_game_functions.sql`, then `0003_prompt_hints.sql`).
3. Copy `.env.example` to `.env.local` and fill it in:

| Variable | What |
|---|---|
| `SUPABASE_URL` | Project URL (Supabase → Settings → API) |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key. Server only, never prefix with `NEXT_PUBLIC_` |
| `ADMIN_PASSWORD` | Password for `/admin` |
| `APP_SECRET` | Any long random string (signs the admin cookie, hashes IPs) |

4. `npm run load`: builds the content from `data/` and loads it into Supabase. All generated prompts start as **pending**; approve them in `/admin` before they're used in games.
5. `npm run dev` and open http://localhost:3000.

**Try it without a database:** run `npm run content` then `npm run dev` with no Supabase variables set. The game runs in *local mode*: every generated prompt is playable and picks are kept in memory until the server restarts. Production always needs Supabase.

To use local mode while Supabase is configured (for example before any prompts are approved), start the server with `SKYILLION_LOCAL=1`. It is for testing only; never set it on Vercel.

Other commands: `npm run content` (build `generated/content.json` and print a report, no database needed), `npm test`, `npm run typecheck`, `npm run lint`.

## Updating the data

1. Replace the files in `data/` with the new export (keep the same file names).
2. Optional: `npm run popularity` to refresh `data/popularity.json` (see below).
3. `npm run load`.

Re-running never throws away admin work: approvals, edited wording, admin-added/removed answers, disabled aliases and real pick counts are kept. New prompts arrive as pending. Prompts the data no longer supports are flagged **stale** in admin, not deleted.

### Item icons

The dataset doesn't include icon data yet. `data/build.py` has been extended to export an `icon` field (`itemid`, `damage`, `skull_texture`) for items, pets and NPCs. To get icons, re-run the build against a local copy of the NEU repo:

```
python3 data/build.py <NEU-REPO> <SkyHanni-REPO> data/wiki_excluded.json data
python3 data/cosmetics.py <NEU-REPO> data/wiki_excluded.json data/fire_sales.txt data
npm run load
```

Until then the game shows coloured rarity tiles.

## Scoring

An answer's ratio = (its picks ÷ total picks for the prompt) × (number of valid answers), i.e. how it compares to an even split. Tiers (in `TIERS`): COMMON ≥ 2 (10 pts), UNCOMMON ≥ 1 (25), RARE ≥ 0.5 (45), EPIC ≥ 0.25 (65), LEGENDARY ≥ 0.1 (85), MYTHIC < 0.1 (100).

### Real-world popularity (`npm run popularity`)

`scripts/fetch-popularity.ts` collects two public signals and saves them to `data/popularity.json`:

- **Hypixel auction house** (`api.hypixel.net/v2/skyblock/auctions`, no key): how many live listings each item, pet and armor set has. A set counts the listings of its pieces.
- **Hypixel SkyBlock Wiki** (`hypixelskyblock.minecraft.wiki`): how many wiki articles link to each answer's page. Rift copies of NPCs use their own page ("Jerry (Rift)").

They only change the order of the starting picks within each prompt (`wikiFactor` and `auctionFactor` in `COLD_START`). Real player picks are stored separately and are never touched. Run it now and then, then `npm run load`. The build works without the file.

### Mob type hints

Mob prompts use SkyBlock's own mob types, which differ from Minecraft's: a Skeleton is *Skeletal*, not *Undead*. A mob can have several types (Undead Skeleton is Undead and Skeletal). The data export sometimes lists only one, so `npm run mobtypes` (`scripts/fetch-mob-types.ts`) reads every type list on the wiki into `data/mob_types_wiki.json`, and the builder uses the union of both. Mobs only the wiki lists are added as answers. Each mob-type prompt shows a short hint from the [Mob Types](https://hypixelskyblock.minecraft.wiki/w/Mob_Types) page of the Hypixel SkyBlock Wiki (CC BY-NC-SA 3.0). The table is `MOB_TYPE_HINTS` in `scripts/content/generators.ts`.

### Cold start (starting picks)

Before real players exist, each answer gets starting picks (`COLD_START` in `src/config/game.ts`):

1. **Weight** from data signals: `rarityWeight × fame × progression × endgame × kindWeight`
   - *fame* = 1 + 0.6 × log2(1 + mentions): how often the name appears in other entries (lore, mob descriptions, perks, pet-skin targets, drop tables). A rough stand-in for "how well known".
   - *progression* = 1 + 0.4 × (1 − p), with p from requirements (skill level, Catacombs floor, slayer level, HOTM tier, Kuudra tier): early items are owned by more players.
   - *endgame* = ×1.5 for famous late-game gear (F6/F7/Master Mode, slayer 5+, Kuudra Burning+).
   - *rarity* (COMMON 1.5 … MYTHIC 0.9) and *kind* (bosses 1.5, minibosses 1.2, regular mayors 1.3).
2. Answers are **ranked** by weight, and the answer at rank quantile q gets `2 × A × e^(−5q)` picks (A makes the average ratio exactly 1). Every prompt therefore starts with ≈18% Common, 14% Uncommon, 14% Rare, 14% Epic, 18% Legendary, 22% Mythic answers.
3. Real picks are added on top. A prompt with N answers starts with ≈2N seed picks, so once it has a couple of plays per answer, real players decide the tiers.

The data has no real popularity numbers, so the starting order is an educated guess. That's why real picks take over quickly.

## How a dig works

- `POST /api/dig` starts a dig: today's prompts (daily mode, chosen once per UTC day by a date-seeded shuffle and stored in `daily`, so everyone gets the same five) or random approved prompts (practice).
- `POST /api/reveal` is called when a prompt appears and returns a signed token holding the reveal time, so answer timing is measured on the server.
- `POST /api/preview` powers the live "Matches: …" line under the input: it returns what the typed text would be read as (name and rarity), whether or not it's right for this prompt, so it never gives away a correct answer. Rate-limited by `ABUSE.previewsPerMinute`.
- `POST /api/answer` judges a guess (`src/lib/match.ts`).
  - **Wrong guesses don't end the prompt.** The player sees why ("Hyperion isn't a bow.") and keeps guessing while the timer runs. Wrong guesses send no answer lists back, so they can't be used to peek.
  - **Autocorrect** is generous toward this prompt's answers (`MATCHING.answerEdits`: 1 slip for 4–5 letters, 2 for 6–9, 3 for longer; a swap of two letters counts as one). The start of a name works too ("terminat" gives Terminator).
  - **A correct guess** is scored (`src/lib/scoring.ts`) and ends the prompt. Part of a name is enough when it fits exactly one answer ("safari" on the Elephant skin prompt gives Safari Elephant Skin, and "shadow asasin" on a helmet prompt gives Shadow Assassin Helmet). A part that fits several answers asks for more of the name. Words every answer shares ("elephant", "skin") or that only name the kind of thing ("helmet") never count on their own. If what you typed is itself the exact name of something else in SkyBlock, only an exact part counts, so "Leather" isn't turned into Feather Ring.
  - After an answer, the dig plays and the next prompt opens by itself (`GAME.advanceDelayMs`).
  - **When the timer runs out**, whatever is in the box is judged one last time. A correct answer still scores; anything else scores 0.
  - A pick counts toward popularity only once per player per prompt per UTC day, and only if it took at least `ABUSE.minAnswerMs`. Guesses are rate-limited per player and per IP. Anything arriving more than 3 s after the timer, by the server's clock, scores 0.
- Each browser gets a random player ID stored in localStorage. No login.
- Fonts: [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) for titles and buttons, [VT323](https://fonts.google.com/specimen/VT323) for in-game text (chat, scoreboard, tooltips, action bar). Both are under the SIL Open Font License and served through `next/font`.

## Results screen

The end screen shows a histogram of how deep players dug, with your bar highlighted, and what share of players you beat. **For now it uses sample data** (`sampleDistribution` in `src/components/DepthChart.tsx`), and the chart says so. Real scores replace it when runs are stored (stage 5).

## Admin test mode

On the home screen press **T** (or **/**, or the Chat button) and type `/admin <password>`, where the password is the server's `ADMIN_PASSWORD`. Admin mode then stays on in that browser for 30 days; `/admin off` turns it off.

- A command block appears in the Expeditions chest. It opens **Test a Category**: every prompt category with approved prompts. Pick one, or type `/test <category>` (e.g. `/test pets`), to start a dig of up to 5 random prompts from it.
- In a test dig, the **Random** button mines a random right answer from the rarities you tick under it (Legendary and Mythic to start).
- Test digs never count: no picks are recorded and your local stats don't change.
- `/help` lists the commands. The server checks the password and signs the admin token (`src/server/admin.ts`, `/api/admin`), with 10 tries a minute per IP.

## The look

The UI copies SkyBlock's own pieces, with original art:

- **Home**: an *Expeditions* chest menu (`src/components/Home.tsx`). Mining Expedition starts today's dig; Dungeon Delve and Slayer Hunt are locked ("COMING SOON"); Practice, Your stats (kept on this device: today's best depth and digs played) and Daily dig info. Hovering a slot shows an item tooltip; on phones the first tap shows it and the second tap acts.
- **The dig** (`src/components/Game.tsx`, `Hud.tsx`): boss bar timer, the prompt in a tooltip panel with a live "Matches:" line, the Lift (this island's floors), the scoreboard sidebar, chat for game events, the action bar and a hotbar (slot 1 is your tool, slots 2–6 this dig's answers). Results show inside the prompt box and in chat; there's no separate reveal page. Phones get the same pieces stacked, with a 6-slot hotbar.
- **The background** (`src/components/DigScene.tsx`): one cross-section per stop of the route, with its scenery. Levels are stacked tight: one block of rock, then a 4-block cave, so the floors above and below stay in view. The camera glides at an even pace from where it is to where your new depth puts it. The player's tool upgrades as you pass each tool's depth (a reward only; it never changes scoring).

### Route, tools and expeditions

Everything about the route is in `src/config/expeditions.ts`: each stop's start depth, textures, scenery and Lift icon, the tool ladder, and the expeditions list (Dungeon Delve and Slayer Hunt are entries with no route yet). Max depth is 500 blocks (5 prompts × 100 points).

Tool rarity and Mining Speed come from `data/tools.json`: `npm run content` writes them to `src/config/route-data.json` (committed, so the site builds without `/data`) and fails if a tool in the config isn't in the data.

The scoreboard's dig number counts from `FIRST_DAILY_DAY` in the same file; set it to your launch day. Its season and clock follow SkyBlock's calendar (a 20-minute day counted from the SkyBlock epoch), for flavour only.

**Icons and blocks are the real Minecraft/SkyBlock ones.** `npm run icons` reads the NEU repo (NotEnoughUpdates-REPO) and writes `data/icons.json`: each answer gets its head skin (served by textures.minecraft.net, drawn as a 3D head by `src/components/McIcon.tsx`) or its vanilla item texture (copied into `public/mc/` from Minecraft 1.21.10; leather armour keeps its dye). Mobs NEU has no item for get a matching spawn egg. Run `npm run content` and `npm run load` afterwards so the icons reach the database. About 94% of answers have an icon; the rest fall back to the drawn icons in `src/lib/icons.tsx`. The scene is built from them too (`src/lib/mc.ts`, `DigScene`): block textures for the rock and caves, stained glass for Crystal Hollows gemstones, polished diorite for titanium, packed-ice spikes, pointed dripstone and lava, and real SkyBlock heads for the Scatha (its head only: the game data has no body texture) and the Glacite corpses. The miner's head is a random one of MashClash, Hypixel, Technoblade, SpekCz and PichuXYZ each dig (`MINER_SKINS` in `src/config/expeditions.ts`). The expedition tools use their own SkyBlock textures, from the item images on the Hypixel SkyBlock wiki (`scripts/fetch-tool-art.ts`, part of `npm run icons`). Textures © Mojang; head skins belong to their creators.

The GUI pieces (chest panel, slot, glass pane, button, tooltip, hotbar) are drawn in `scripts/build-gui.ts`, which writes them to `src/app/mc-gui.css` as 9-slice pixel images (`npm run gui` after editing). `--px` sets the GUI scale: 3 screen pixels per GUI pixel, 2 on phones.

The timer bars run as CSS animations and the HUD pieces are memoised, so the page re-renders about once a second while a prompt is open, not every frame.

