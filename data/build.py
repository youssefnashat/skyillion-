#!/usr/bin/env python3
"""Build a clean Hypixel SkyBlock dataset from the NEU repo (+ SkyHanni repo + wiki removal lists).

Usage: python3 build.py <NEU-REPO dir> <SkyHanni-REPO dir> <wiki_excluded.json> <out dir>
"""
import json, glob, os, re, sys, collections

NEU, SH, EXCL, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)

RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY SPECIAL', 'ULTIMATE', 'ADMIN', 'SUPREME']
RAR_RE = re.compile(r'^(?:a )?(VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|ULTIMATE|ADMIN|SUPREME)\b ?(.*?)(?: a)?$')
PUA = re.compile(r'[-]')


def clean(s):
    s = re.sub(r'§.', '', s or '')
    s = PUA.sub('', s)
    return re.sub(r'\s+', ' ', s).strip()


def j(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', clean(s).lower().replace("'", '')).strip()


AREA = {**j(f'{NEU}/constants/islands.json').get('area_names', {}), **j(f'{NEU}/constants/misc.json').get('area_names', {})}
AREA.setdefault('dungeon', 'The Catacombs')
excl_src = j(EXCL)
EXCLUDED = {}
ID_EXCL = excl_src.get('_id_overrides', {})
for cat, names in excl_src.items():
    if isinstance(names, list) and not cat.startswith('_'):
        for n in names:
            if re.search(r'\((Legacy|Old|Admin|helmet|Enchantment|Admin-only Item)\)$', n):
                continue  # handled by _id_overrides or not an item
            EXCLUDED[norm(n)] = cat

STAT_RE = re.compile(r'^([A-Z][A-Za-z\' ]{1,30}): ([+-]?[\d,.]+)(%?)')
ABIL_RE = re.compile(r'^(Ability|Item Ability|Full Set Bonus|Set Bonus|Piece Bonus|Tiered Bonus|Dungeon Ability|Shortbow|Mining Ability|Pickaxe Ability)(?: \([^)]*\))?: (.+?)(?:\s+(RIGHT CLICK|LEFT CLICK|SNEAK RIGHT CLICK|SNEAK|HOLD RIGHT CLICK|RIGHT CLICK TWICE))?$')


SKULL_RE = re.compile(r'textures:\[0:\{Value:"([A-Za-z0-9+/=]+)"')


def icon_of(d):
    """Minecraft icon info for a NEU item: vanilla item id, damage value, and skull texture (base64) for heads."""
    m = SKULL_RE.search(d.get('nbttag') or '')
    return {'itemid': d.get('itemid'), 'damage': d.get('damage', 0), 'skull_texture': m.group(1) if m else None}


def parse_lore(lore):
    lines = [clean(l) for l in lore]
    out = {'stats': {}, 'abilities': [], 'requirements': [], 'rarity': None, 'type': None}
    for l in reversed(lines):
        m = RAR_RE.match(l)
        if m:
            out['rarity'], out['type'] = m.group(1), (m.group(2).strip() or None)
            break
    i = 0
    while i < len(lines):
        l = lines[i]
        m = STAT_RE.match(l)
        if m and m.group(1) not in out['stats'] and not l.startswith(('Cost', 'Cooldown', 'Mana Cost', 'Soulflow Cost')):
            try:
                out['stats'][m.group(1)] = float(m.group(2).replace(',', '')) if '.' in m.group(2) else int(m.group(2).replace(',', ''))
            except ValueError:
                pass
        a = ABIL_RE.match(l)
        if a:
            desc = []
            k = i + 1
            while k < len(lines) and lines[k] and not ABIL_RE.match(lines[k]):
                desc.append(lines[k]); k += 1
            out['abilities'].append({'kind': a.group(1), 'name': re.sub(r'\s*\(\d+/\d+\)$', '', a.group(2).strip()), 'trigger': a.group(3), 'description': ' '.join(desc)})
        if 'Requires' in l:
            out['requirements'].append(l.lstrip('❣ ').strip())
        i += 1
    out['lore_text'] = '\n'.join(lines)
    return out


WEAPON_T = {'SWORD', 'LONGSWORD', 'BOW', 'WAND', 'FISHING WEAPON', 'DEPLOYABLE WEAPON'}
ARMOR_T = {'HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'}
EQUIP_T = {'NECKLACE', 'CLOAK', 'BELT', 'GLOVES', 'BRACELET'}
TOOL_T = {'AXE', 'PICKAXE', 'DRILL', 'HOE', 'SHOVEL', 'SHEARS', 'FARMING TOOL', 'FISHING ROD', 'GAUNTLET', 'CHISEL', 'VACUUM', 'WATERING CAN', 'LASSO', 'FISHING NET'}


def categorize(t, iid):
    if t in ('a', 'A'): t = None
    if t and 'SHARD (ID' in t: return 'shard'
    if not t:
        return 'material_or_misc'
    base = t.replace('DUNGEON ', '').replace('SLAYER ', '').strip()
    if base in WEAPON_T: return 'weapon'
    if base in ARMOR_T: return 'armor'
    if base in EQUIP_T: return 'equipment'
    if base in ('ACCESSORY', 'HATCESSORY'): return 'accessory'
    if base in TOOL_T: return 'tool'
    if base == 'PET': return 'pet'
    if base == 'PET ITEM': return 'pet_item'
    if base in ('REFORGE STONE', 'POWER STONE'): return 'reforge_or_power_stone'
    if base == 'COSMETIC' or base == 'DYE': return 'cosmetic'
    if base == 'SEA CREATURE': return 'sea_creature_entry'
    return base.lower().replace(' ', '_')


items, npcs, mobs_raw, mayors, pets_raw = [], [], [], [], collections.defaultdict(dict)
for f in sorted(glob.glob(f'{NEU}/items/*.json')):
    d = j(f)
    iid = d['internalname']
    name = clean(d.get('displayname'))
    wiki = next((u for u in d.get('info', []) if 'hypixelskyblock.minecraft.wiki' in u or 'wiki.hypixel.net' in u), None)
    if iid.endswith('_NPC'):
        nn = re.sub(r'\s*\(NPC\)$', '', name)
        if EXCLUDED.get(norm(nn)): continue
        npcs.append({'id': iid, 'name': nn, 'island_id': d.get('island'),
                     'island': AREA.get(d.get('island'), d.get('island')), 'x': d.get('x'), 'y': d.get('y'), 'z': d.get('z'),
                     'lore': ' '.join(clean(l) for l in d.get('lore', []) if clean(l)), 'wiki': wiki, 'icon': icon_of(d)})
        continue
    if 'MAYOR' in iid and (iid.endswith('_MONSTER') or iid.endswith('_MAYOR')):
        mayors.append((iid, name, [clean(l) for l in d.get('lore', [])], wiki))
        continue
    suf = iid.rsplit('_', 1)[-1]
    if suf in ('MONSTER', 'BOSS', 'MINIBOSS', 'CREATURE', 'SC'):
        mobs_raw.append((iid, suf, name, d))
        continue
    if ';' in iid and d.get('itemid') == 'minecraft:skull' and re.match(r'^\[Lvl', name):
        base, r = iid.split(';', 1)
        pets_raw[base][r] = d
        continue
    p = parse_lore(d.get('lore', []))
    cat = categorize(p['type'], iid)
    if d.get('vanilla'):
        cat = 'vanilla_minecraft'
    ex = ID_EXCL.get(iid) or EXCLUDED.get(norm(name)) or (('Admin Only') if p['rarity'] == 'ADMIN' else None)
    items.append({'id': iid, 'name': name, 'rarity': p['rarity'], 'type': p['type'], 'category': cat,
                  'dungeon': bool(p['type'] and 'DUNGEON' in p['type']), 'stats': p['stats'], 'abilities': p['abilities'],
                  'requirements': p['requirements'], 'wiki': wiki, 'excluded': ex, 'lore': p['lore_text'], 'icon': icon_of(d)})

# starred / upgraded children -> mark as variants of parent
parents = j(f'{NEU}/constants/parents.json')
child_of = {c: p for p, cs in parents.items() for c in cs}
for it in items:
    if it['id'] in child_of:
        it['upgraded_from'] = child_of[it['id']]

current = [i for i in items if not i['excluded']]

# ---------- pets ----------
petnums = j(f'{NEU}/constants/petnums.json')
petc = j(f'{NEU}/constants/pets.json')
ptypes = petc.get('pet_types', {})
RIDX = {'0': 'COMMON', '1': 'UNCOMMON', '2': 'RARE', '3': 'EPIC', '4': 'LEGENDARY', '5': 'MYTHIC'}
pets = []
for base, rs in sorted(pets_raw.items()):
    top_r = max(rs, key=lambda r: int(r) if r.isdigit() else -1)
    d = rs[top_r]
    rname = RIDX.get(top_r, top_r)
    lines = [clean(l) for l in d.get('lore', [])]
    nums = (petnums.get(base, {}).get(rname, {}) or {}).get('100') or {}
    other = nums.get('otherNums', [])
    stats_n = nums.get('statNums', {})

    def fill(s):
        s = re.sub(r'\{(\d+)\}', lambda m: str(other[int(m.group(1))]) if int(m.group(1)) < len(other) else m.group(0), s)
        return re.sub(r'\{([A-Z_]+)\}', lambda m: str(stats_n.get(m.group(1), m.group(0))), s)
    lines = [fill(l) for l in lines]
    perks, cur = [], None
    body = lines[1:]
    stat_block, i = {}, 0
    blocks, blk = [], []
    for l in body:
        if l == '':
            if blk: blocks.append(blk); blk = []
        else:
            blk.append(l)
    if blk: blocks.append(blk)
    for b in blocks:
        if all(STAT_RE.match(x) for x in b):
            for x in b:
                m = STAT_RE.match(x); stat_block[m.group(1)] = m.group(2) + m.group(3)
        elif len(b) >= 2 and not b[0].startswith(('Right-click', 'Held Item', 'MAX LEVEL')) and not RAR_RE.match(b[-1]):
            perks.append({'name': b[0], 'description': ' '.join(b[1:])})
    name = re.sub(r'^\[Lvl[^\]]*\]\s*', '', clean(d['displayname']))
    pets.append({'id': base, 'name': name, 'skill': ptypes.get(base) or (lines[0].replace(' Pet', '') if lines else None),
                 'rarities': [RIDX.get(r, r) for r in sorted(rs, key=lambda r: int(r) if r.isdigit() else 9)],
                 'max_rarity_shown': rname, 'stats_at_lvl100': stat_block, 'perks_at_max_rarity': perks, 'icon': icon_of(d),
                 'excluded': EXCLUDED.get(norm(name + ' pet')) or EXCLUDED.get(norm(name))})

# ---------- mobs ----------
best = j(f'{NEU}/constants/bestiary.json')
best_islands = {}
for key, v in best.items():
    if isinstance(v, dict) and 'mobs' in v:
        best_islands[key] = {'island': v.get('name'), 'mobs': [clean(m.get('name')) for m in v['mobs']]}
        for sub in v.get('subcategories', {}).values() if isinstance(v.get('subcategories'), dict) else []:
            pass
mob_island_from_best = collections.defaultdict(set)
for key, v in best_islands.items():
    for m in v['mobs']:
        mob_island_from_best[norm(m)].add(v['island'])
KIND = {'MONSTER': 'mob', 'BOSS': 'boss', 'MINIBOSS': 'miniboss', 'CREATURE': 'event/garden creature', 'SC': 'sea creature'}
mobs = []
for iid, suf, name, d in mobs_raw:
    lines = [clean(l) for l in d.get('lore', [])]
    mtype = next((l.split(':', 1)[1].strip() for l in lines if l.lower().startswith('mob type')), None)
    found = ' '.join(l for l in lines[lines.index('') + 1:] if l) if '' in lines else ''
    variants = []
    for r in d.get('recipes', []):
        if r.get('type') == 'drops':
            variants.append({'name': clean(r.get('name')), 'level': r.get('level'), 'island': AREA.get(r.get('panorama'), r.get('panorama')),
                             'coins': r.get('coins'), 'combat_xp': r.get('combat_xp'),
                             'drops': [{'item': x.get('id'), 'chance': x.get('chance')} for x in r.get('drops', [])]})
    clean_name = re.sub(r'\s*\((Monster|BOSS|MINIBOSS|Event Creature|Sea Creature|Creature)[^)]*\)$', '', name, flags=re.I)
    islands = sorted({v['island'] for v in variants if v['island']} | mob_island_from_best.get(norm(clean_name), set()))
    if EXCLUDED.get(norm(clean_name)) and clean_name not in ('Sea Guardian', 'Pigman'): continue
    mobs.append({'id': iid, 'name': clean_name, 'kind': KIND[suf], 'mob_types': mtype, 'islands': islands,
                 'description': found, 'variants': variants, 'wiki': next((u for u in d.get('info', []) if 'wiki' in u), None)})

sea = j(f'{SH}/constants/SeaCreatures.json')
sea_creatures = []
for water, v in sea.items():
    for n, s in v.get('sea_creatures', {}).items():
        sea_creatures.append({'name': n, 'water_type': water, 'rarity': s.get('rarity'), 'fishing_xp': s.get('fishing_experience'),
                              'rare': s.get('rare', False), 'catch_message': s.get('chat_message')})

# ---------- mayors ----------
mayor_out = []
for iid, name, lines, wiki in mayors:
    nm = re.sub(r'\s*\([^)]*\)$', '', name)
    body = lines[1:] if lines and lines[0] in ('Candidate', 'Mayor') else lines
    blocks, blk = [], []
    for l in body:
        if l == '':
            if blk: blocks.append(blk); blk = []
        else: blk.append(l)
    if blk: blocks.append(blk)
    perks = [{'name': b[0], 'description': ' '.join(b[1:])} for b in blocks if len(b) >= 1 and not b[0].startswith('Candidate')]
    mayor_out.append({'id': iid, 'name': nm, 'special': 'SPECIAL' in iid, 'perks': perks, 'wiki': wiki,
                      'status': ID_EXCL.get(iid) or ('special mayor (elected only in special years)' if 'SPECIAL' in iid else ('Hoppity rabbit faction mayor (event)' if 'RABBIT' in iid else 'regular candidate')),
                      'note': name})

# ---------- armor sets ----------
sets = collections.defaultdict(list)
for it in current:
    if it['category'] == 'armor' and not it['id'].startswith('STARRED_'):
        key = re.sub(r'_(HELMET|CHESTPLATE|LEGGINGS|BOOTS|HAT|HOOD|CAP|MASK|CROWN|TUNIC|TROUSERS|SLIPPERS|SHOES|SANDALS|GALOSHES|PANTS|JACKET)$', '', it['id'])
        sets[key].append(it)
armor_sets = []
for key, ps in sorted(sets.items()):
    bonus = [a for p in ps for a in p['abilities'] if a['kind'] in ('Full Set Bonus', 'Set Bonus', 'Tiered Bonus')]
    nm = re.sub(r"\s+(Helmet|Chestplate|Leggings|Boots|Hat|Hood|Cap|Mask|Crown|Tunic|Trousers|Slippers|Shoes|Sandals|Galoshes|Pants|Jacket)$", '', ps[0]['name'])
    if EXCLUDED.get(norm(nm)) or EXCLUDED.get(norm(nm + ' armor')) or EXCLUDED.get(norm('armor of ' + nm)):
        continue
    armor_sets.append({'set_id': key, 'name': nm, 'pieces': [p['id'] for p in ps], 'piece_names': [p['name'] for p in ps],
                       'rarities': sorted({p['rarity'] for p in ps if p['rarity']}), 'dungeon': any(p['dungeon'] for p in ps),
                       'set_bonus': bonus[0] if bonus else None, 'is_full_set': len(ps) >= 4})

# accessory families (talisman -> ring -> artifact -> relic)
misc = j(f'{NEU}/constants/misc.json')
upg = misc.get('talisman_upgrades', {})
fam = {}
for low, highs in upg.items():
    fam.setdefault(low, low)
    for h in highs: fam[h] = fam.get(low, low)

def slim(i):
    return {k: v for k, v in i.items() if k != 'lore'}

def dump(name, data):
    with open(f'{OUT}/{name}', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)

by_cat = collections.defaultdict(list)
for it in current:
    by_cat[it['category']].append(it)

weapons = [slim(i) for i in by_cat['weapon']]
accs = [{**slim(i), 'family_base': fam.get(i['id'])} for i in by_cat['accessory']]
dump('weapons.json', weapons)
dump('armor_pieces.json', [slim(i) for i in by_cat['armor']])
dump('armor_sets.json', armor_sets)
dump('accessories.json', accs)
dump('equipment.json', [slim(i) for i in by_cat['equipment']])
dump('tools.json', [slim(i) for i in by_cat['tool']])
dump('pets.json', [p for p in pets if not p['excluded']])
dump('npcs.json', sorted(npcs, key=lambda n: (n['island'] or '', n['name'])))
dump('mobs.json', sorted(mobs, key=lambda m: m['name']))
dump('mobs_by_island_bestiary.json', best_islands)
dump('sea_creatures.json', sea_creatures)
dump('mayors.json', mayor_out)
dump('items_all_current.json', current)
dump('excluded_items.json', [{'id': i['id'], 'name': i['name'], 'reason': i['excluded']} for i in items if i['excluded']])

npc_by_island = collections.defaultdict(list)
for n in npcs: npc_by_island[n['island'] or 'Unknown'].append(n['name'])
summary = {
    'built_from': {'neu_repo': 'github.com/NotEnoughUpdates/NotEnoughUpdates-REPO', 'skyhanni_repo': 'github.com/hannibal002/SkyHanni-REPO',
                   'wiki_exclusions': 'hypixelskyblock.minecraft.wiki: Category Legacy items, Unobtainable items, Admin Only'},
    'counts': {'items_current': len(current), 'items_excluded': sum(1 for i in items if i['excluded']), 'weapons': len(weapons),
               'armor_pieces': len(by_cat['armor']), 'armor_sets': len(armor_sets), 'accessories': len(accs), 'equipment': len(by_cat['equipment']),
               'tools': len(by_cat['tool']), 'pets': len([p for p in pets if not p['excluded']]), 'npcs': len(npcs), 'mobs': len(mobs),
               'sea_creatures': len(sea_creatures), 'mayors': len(mayor_out), 'bestiary_islands': len(best_islands)},
    'item_categories': {k: len(v) for k, v in sorted(by_cat.items(), key=lambda kv: -len(kv[1]))},
    'npcs_per_island': {k: len(v) for k, v in sorted(npc_by_island.items())},
}
dump('_summary.json', summary)
print(json.dumps(summary['counts'], indent=1))
