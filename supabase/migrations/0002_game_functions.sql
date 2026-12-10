-- Atomic helpers called by the Next.js server (service role).

-- Record a correct answer. Inserts one pick per (player, prompt, day); if this is the first
-- pick today AND it counts (not too fast / not rate limited), bumps the answer's real_picks.
-- Returns true when the pick was counted.
create or replace function record_pick(
  p_player uuid, p_prompt bigint, p_day date, p_entity text, p_ms integer, p_ip text, p_counted boolean
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_id bigint;
begin
  insert into picks (player_id, prompt_id, day, entity_id, counted, ms, ip_hash)
  values (p_player, p_prompt, p_day, p_entity, p_counted, p_ms, p_ip)
  on conflict (player_id, prompt_id, day) do nothing
  returning id into inserted_id;

  if inserted_id is null or not p_counted then
    return false;
  end if;

  update prompt_answers set real_picks = real_picks + 1
  where prompt_id = p_prompt and entity_id = p_entity;
  return true;
end;
$$;

-- Fixed one-minute window rate limit. Returns true if the request is allowed.
create or replace function hit_rate_limit(p_key text, p_limit integer) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  w timestamptz := date_trunc('minute', now());
  n integer;
begin
  insert into rate_limits (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = rate_limits.count + 1
  returning count into n;
  -- occasional cleanup of old windows
  if random() < 0.01 then
    delete from rate_limits where window_start < now() - interval '1 hour';
  end if;
  return n <= p_limit;
end;
$$;

revoke all on function record_pick(uuid, bigint, date, text, integer, text, boolean) from public, anon, authenticated;
revoke all on function hit_rate_limit(text, integer) from public, anon, authenticated;
