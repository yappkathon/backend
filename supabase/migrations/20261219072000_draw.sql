-- PRD 04–06. Join and profile writes must take the same room lock first.
create function public.game_draw_room(p_room_id uuid, p_session_hash bytea)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  host boolean;
  givers uuid[];
  receivers uuid[];
  roles text[];
  n integer;
  completed integer;
  j integer;
  temp_id uuid;
  max_attempts constant integer := 100;
begin
  select status into phase from public.rooms where id = p_room_id for update;
  select is_host into host from public.participants
  where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if not host then raise exception 'forbidden'; end if;
  if phase <> 'waiting' then raise exception 'wrong_phase'; end if;

  select array_agg(p.id order by p.id), count(profile.participant_id)
    into givers, completed
  from public.participants p
  left join public.profiles profile on profile.room_id = p.room_id and profile.participant_id = p.id
  where p.room_id = p_room_id;
  n := cardinality(givers);
  if n < 3 then raise exception 'too_few_players'; end if;
  if completed <> n then raise exception 'profiles_pending'; end if;

  -- D2: Fisher–Yates with rejection of fixed points only. Reciprocal pairs are valid.
  for attempt in 1..max_attempts loop
    receivers := givers;
    for i in reverse n..2 loop
      j := 1 + floor(random() * i)::integer;
      temp_id := receivers[i];
      receivers[i] := receivers[j];
      receivers[j] := temp_id;
    end loop;
    exit when not exists (
      select from generate_series(1, n) as s(k) where givers[k] = receivers[k]
    );
    if attempt = max_attempts then raise exception 'internal'; end if;
  end loop;

  -- D3: re-roll all roles, never the accepted matching.
  for attempt in 1..max_attempts loop
    roles := array(
      select case when random() < 0.5 then 'good' else 'anti' end
      from generate_series(1, n)
    );
    exit when 'good' = any(roles) and 'anti' = any(roles);
    if attempt = max_attempts then raise exception 'internal'; end if;
  end loop;

  insert into public.assignments (room_id, giver_id, receiver_id, role)
  select p_room_id, givers[k], receivers[k], roles[k] from generate_series(1, n) as s(k);
  get diagnostics completed = row_count;
  if completed <> n then raise exception 'internal'; end if;

  update public.rooms set status = 'playing' where id = p_room_id;
  return jsonb_build_object('status', 'playing');
end;
$$;

revoke execute on function public.game_draw_room(uuid, bytea) from public, anon, authenticated;
grant execute on function public.game_draw_room(uuid, bytea) to service_role;
