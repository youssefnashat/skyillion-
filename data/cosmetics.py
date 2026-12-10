#!/usr/bin/env python3
"""Cosmetics: dyes, pet skins, item/helmet skins, runes, barn/greenhouse/minion/backpack/power-orb skins, cosmetic hats.

Usage: python3 cosmetics.py <NEU-REPO> <wiki_excluded.json> <fire_sales.txt> <out dir>
"""
import json, glob, re, sys, collections

NEU, EXCL, FS, OUT = sys.argv[1:5]
PUA = re.compile(r'[-]')
RAR = re.compile(r'^(?:a )?(VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|ULTIMATE|ADMIN|SUPREME)\b ?(.*?)(?: a)?$')
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}


def clean(s):
    return re.sub(r'\s+', ' ', PUA.sub('', re.sub(r'§.', '', s or ''))).strip()


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', clean(s).lower().replace("'", '')).strip()


def j(p):
    return json.load(open(p, encoding='utf-8'))


excl = j(EXCL)
EX = {norm(n): c for c, ns in excl.items() if isinstance(ns, list) and not c.startswith('_') for n in ns}
FIRE = [n.strip() for n in open(FS, encoding='utf-8').read().split('|') if n.strip()]
FIRE_N = {norm(n) for n in FIRE}
FIRE_PAREN = {}  # "Baby Skin (Holy)" -> ("baby skin", "holy")
for n in FIRE:
    m = re.match(r'^(.*?) \((.*)\)$', n)
    if m:
        FIRE_PAREN.setdefault(norm(m.group(1)), set()).add(norm(m.group(2)))

# every mob drop, to find dropped dyes / skins
drop_src = collections.defaultdict(list)
for f in glob.glob(f'{NEU}/items/*.json'):
    d = j(f)
    iid = d['internalname']
    if iid.rsplit('_', 1)[-1] in ('MONSTER', 'BOSS', 'MINIBOSS', 'CREATURE', 'SC'):
        mob = re.sub(r'\s*\([^)]*\)$', '', clean(d.get('displayname')))
        for r in d.get('recipes', []):
            for x in r.get('drops', []):
                drop_src[x.get('id', '').split(':')[0]].append({'mob': mob, 'chance': x.get('chance')})

out = collections.defaultdict(list)
for f in sorted(glob.glob(f'{NEU}/items/*.json')):
    d = j(f)
    iid = d['internalname']
    name = clean(d.get('displayname'))
    lines = [clean(l) for l in d.get('lore', [])]
    text = '\n'.join(lines)
    rarity, typ = None, None
    for l in reversed(lines):
        m = RAR.match(l)
        if m:
            rarity, typ = m.group(1), m.group(2).strip() or None
            break
    is_rune = bool(re.search(r'_RUNE(;\d+)?$', iid))
    is_dye = iid.startswith('DYE_') or typ == 'DYE'
    if not (typ in ('COSMETIC', 'DYE') or is_rune or is_dye or iid.startswith('PET_SKIN_')):
        continue
    wiki = next((u for u in d.get('info', []) if 'wiki' in u), None)
    target = None
    m = re.search(r'can (?:only )?be applied to (.+?)(?:\.|!|$)', text.replace('\n', ' '))
    if m:
        target = m.group(1).strip()
    base = {'id': iid, 'name': name, 'rarity': rarity, 'wiki': wiki}

    # fire sale match (handles "Baby Skin (Holy)" style wiki names)
    fs = norm(name) in FIRE_N
    if not fs and norm(name) in FIRE_PAREN and target:
        fs = any(t in norm(target) for t in FIRE_PAREN[norm(name)])
    base['fire_sale'] = fs
    base['legacy_or_removed'] = EX.get(norm(name))
    srcs = drop_src.get(iid.split(';')[0], [])
    if srcs:
        base['dropped_by'] = srcs
    desc = ' '.join(l for l in lines if l and not RAR.match(l) and not l.startswith(('Combinable in Anvil', 'Right-click', 'Click to', 'Consumed on use', 'Apply this rune')))

    if is_dye:
        hx = re.search(r'#[0-9A-Fa-f]{6}', text)
        how = 'dropped' if srcs else ('fire sale' if fs else 'other (shop, event, crafting or bundle)')
        out['dyes'].append({**base, 'hex': hx.group(0) if hx else None, 'animated': 'animated' in text.lower() or hx is None,
                            'source_type': how, 'description': desc})
    elif is_rune:
        lvl = int(iid.split(';')[1]) if ';' in iid else None
        applies = lines[1] if len(lines) > 1 and not lines[1].startswith('Requires') else (lines[1] if len(lines) > 1 else None)
        applies = next((l for l in lines[:3] if l and not l.startswith('Requires')), None)
        nm = re.sub(r'^◆\s*', '', name)
        out['runes_raw'].append({**base, 'name': nm, 'base_name': re.sub(r'\s+(I|II|III|IV|V)$', '', nm), 'level': lvl,
                                 'applies_to': applies, 'description': desc})
    elif iid.startswith('PET_SKIN_'):
        pet = re.search(r'applied to (.+?) pets', text.replace('\n', ' '))
        out['pet_skins'].append({**base, 'pet': pet.group(1) if pet else None, 'description': desc})
    else:
        low = text.lower()
        if 'minion skin' in low or iid.endswith('_PERSONALITY'):
            k = 'minion_skins'
        elif 'barn skin' in low:
            k = 'barn_skins'
        elif 'greenhouse' in low:
            k = 'greenhouse_skins'
        elif 'backpack' in low and 'skin' in low:
            k = 'backpack_skins'
        elif 'power orb' in (target or '').lower() or 'power orb' in low:
            k = 'power_orb_skins'
        elif target and re.search(r'helmet|mask|goggles|hood|hat|crown|head', target, re.I):
            k = 'helmet_skins'
        elif target:
            k = 'other_item_skins'
        elif re.search(r'hat|cap|crown|balloon|mask|head', name, re.I):
            k = 'cosmetic_hats'
        else:
            k = 'other_cosmetics'
        out[k].append({**base, 'applies_to': target, 'description': desc})

# group runes by base with all levels
runes = {}
for r in out.pop('runes_raw'):
    g = runes.setdefault(r['base_name'], {'name': r['base_name'], 'applies_to': r['applies_to'], 'levels': [], 'fire_sale': False,
                                          'legacy_or_removed': None, 'description': r['description'], 'wiki': r['wiki']})
    g['levels'].append({'id': r['id'], 'level': r['level'], 'rarity': r['rarity']})
    g['fire_sale'] |= r['fire_sale']
    g['legacy_or_removed'] = g['legacy_or_removed'] or r['legacy_or_removed']
    if r.get('dropped_by'):
        g.setdefault('dropped_by', []).extend(r['dropped_by'])
for g in runes.values():
    g['levels'].sort(key=lambda x: x['level'] or 0)
    t = (g['applies_to'] or '').lower()
    g['slot'] = ('weapon' if re.search(r'sword|weapon|bow|melee', t) else 'armor' if re.search(r'helmet|chestplate|leggings|boots|armor', t)
                 else 'tool' if re.search(r'axe|pickaxe|drill|hoe|rod|shovel|tool', t) else 'other')
out['runes'] = sorted(runes.values(), key=lambda g: g['name'])

fire = sorted([{'id': x.get('id'), 'name': x['name'], 'category': k} for k, v in out.items() for x in v if x.get('fire_sale')], key=lambda x: x['name'])
matched = {norm(x['name']) for x in fire}
cos = {'_info': {'fire_sale_source': 'hypixelskyblock.minecraft.wiki Category:Fire Sales (392 pages, 2026-12-05)',
                 'fire_sale_names_not_found_in_NEU': [n for n in FIRE if norm(n) not in matched and norm(re.sub(r' \(.*\)$', '', n)) not in matched],
                 'note': 'legacy_or_removed = wiki marks it Legacy/Unobtainable/Admin/Historical (still owned by players, no longer obtainable).'},
       'counts': {k: len(v) for k, v in sorted(out.items())},
       **{k: v for k, v in sorted(out.items())},
       'fire_sale_items': fire}
cos['counts']['fire_sale_items'] = len(fire)
cos['counts']['dyes_dropped'] = sum(1 for x in out['dyes'] if x['source_type'] == 'dropped')
with open(f'{OUT}/cosmetics.json', 'w', encoding='utf-8') as f:
    json.dump(cos, f, ensure_ascii=False, indent=1)
print(json.dumps(cos['counts'], indent=1))
print('fire sale names not found:', len(cos['_info']['fire_sale_names_not_found_in_NEU']), cos['_info']['fire_sale_names_not_found_in_NEU'][:40])
