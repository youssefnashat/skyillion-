-- Skyillion schema. All access goes through the Next.js server with the service-role key,
-- so RLS is enabled with no public policies (the anon key can't read or write anything).

create table if not exists entities (
  id          text primary key,           -- NEU item id, or PET:/MOB:/NPC:/MAYOR:/PERK:/SET:/RUNE: prefixed id
  kind        text not null,              -- item | armor_set | pet | mob | npc | mayor | mayor_perk | rune
  name        text not null,
  norm        text not null,              -- normalised name used for matching
  rarity      text,
  category    text,
  type        text,
  dungeon     boolean not null default false,
  fire_sale   boolean not null default false,
  legacy      boolean not null default false,
  icon        jsonb,                      -- {itemid, damage, skull_texture} when the data has it
  wiki        text,
  tooltip     jsonb not null default '[]',
  weight      real not null default 1,    -- cold-start weight (see COLD_START in src/config/game.ts)
  updated_at  timestamptz not null default now()
);
create index if not exists entities_norm_idx on entities (norm);

-- Every name in the data (not only answers), so the game can say "Hyperion isn't a bow".
create table if not exists known_names (
  norm   text not null,
  name   text not null,
  kind   text not null,
  type   text,
  rarity text,
  primary key (norm, name, kind)
);

create table if not exists prompts (
  id             bigserial primary key,
  gen_key        text unique,             -- stable generator key; null for hand-written prompts
  family         text not null default 'manual',
  text           text not null,
  generated_text text,                    -- what the generator produced (text may be an admin edit)
  text_edited    boolean not null default false,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  source         text not null default 'generated' check (source in ('generated','manual')),
  stale          boolean not null default false, -- generator no longer produces it (data changed)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists prompts_status_idx on prompts (status);

create table if not exists prompt_answers (
  prompt_id   bigint not null references prompts(id) on delete cascade,
  entity_id   text   not null references entities(id) on delete cascade,
  seed_picks  real   not null default 0,  -- cold-start picks
  real_picks  integer not null default 0, -- counted player picks
  source      text   not null default 'generated' check (source in ('generated','admin')),
  removed     boolean not null default false, -- admin removed it, or the generator dropped it
  primary key (prompt_id, entity_id)
);

create table if not exists aliases (
  term     text primary key,              -- normalised slang term
  target   text not null,                 -- display name of the answer it means
  source   text not null default 'seed' check (source in ('seed','auto','admin')),
  enabled  boolean not null default true
);

create table if not exists islands (
  id     text primary key,
  island text not null,
  name   text not null,
  depth  integer not null,
  sky    text not null,
  block  text not null,
  sort   integer not null,
  mobs   text[] not null default '{}',
  npcs   text[] not null default '{}'
);

create table if not exists players (
  id              uuid primary key,
  created_at      timestamptz not null default now(),
  last_seen       timestamptz not null default now(),
  current_streak  integer not null default 0,
  best_streak     integer not null default 0,
  last_daily      date,
  games_played    integer not null default 0
);

create table if not exists picks (
  id         bigserial primary key,
  player_id  uuid not null,
  prompt_id  bigint not null references prompts(id) on delete cascade,
  day        date not null,
  entity_id  text references entities(id) on delete set null,
  counted    boolean not null default false, -- false if too fast / rate-limited
  ms         integer,
  ip_hash    text,
  created_at timestamptz not null default now(),
  unique (player_id, prompt_id, day)          -- one counted pick per player per prompt per day
);

create table if not exists daily (
  day        date primary key,
  prompt_ids bigint[] not null
);

create table if not exists runs (
  id         bigserial primary key,
  player_id  uuid not null,
  mode       text not null check (mode in ('daily','practice')),
  day        date not null,
  score      integer not null,
  depth      integer not null,
  answers    jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists runs_player_idx on runs (player_id, day);

create table if not exists rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (key, window_start)
);

alter table entities       enable row level security;
alter table known_names    enable row level security;
alter table prompts        enable row level security;
alter table prompt_answers enable row level security;
alter table aliases        enable row level security;
alter table islands        enable row level security;
alter table players        enable row level security;
alter table picks          enable row level security;
alter table daily          enable row level security;
alter table runs           enable row level security;
alter table rate_limits    enable row level security;
