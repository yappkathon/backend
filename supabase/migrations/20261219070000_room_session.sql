-- PRD 01–03. Only the server generates tokens. The database receives hashes.
create function public.game_create_room(p_nickname text, p_budget bigint, p_session_hash bytea)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  room public.rooms;
  host_id uuid;
begin
  -- An invite collision retries only the room insert, before creating its host.
  for attempt in 1..5 loop
    insert into public.rooms (invite_code, budget)
    values (upper(replace(gen_random_uuid()::text, '-', '')), p_budget)
    on conflict (invite_code) do nothing
    returning * into room;
    exit when found;
  end loop;
  if room.id is null then raise exception 'internal'; end if;

  insert into public.participants (room_id, nickname, is_host, session_hash)
  values (room.id, p_nickname, true, p_session_hash) returning id into host_id;
  return jsonb_build_object('roomId', room.id, 'inviteCode', room.invite_code, 'participantId', host_id);
end;
$$;

-- Internal lookup. The public invite API omits roomId and status.
create function public.game_invite(p_invite_code text) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'roomId', r.id, 'status', r.status, 'hostNickname', h.nickname, 'budget', r.budget,
    'participantCount', (select count(*) from public.participants p where p.room_id = r.id)
  )
  from public.rooms r
  join public.participants h on h.room_id = r.id and h.is_host
  where r.invite_code = p_invite_code
$$;

create function public.game_join_room(
  p_room_id uuid, p_nickname text, p_session_hash bytea, p_new_session_hash bytea
) returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  member_id uuid;
begin
  -- Same lock order as the draw. Recheck the phase and cookie under this lock.
  select status into phase from public.rooms where id = p_room_id for update;
  if not found then raise exception 'not_found'; end if;

  select id into member_id from public.participants
    where room_id = p_room_id and session_hash = p_session_hash;
  if found then
    return jsonb_build_object('roomId', p_room_id, 'participantId', member_id, 'created', false);
  end if;

  if phase <> 'waiting' then raise exception 'room_closed'; end if;
  insert into public.participants (room_id, nickname, session_hash)
    values (p_room_id, p_nickname, p_new_session_hash)
    on conflict (room_id, nickname) do nothing
    returning id into member_id;
  if not found then raise exception 'nickname_taken'; end if;
  return jsonb_build_object('roomId', p_room_id, 'participantId', member_id, 'created', true);
end;
$$;

-- D1. One snapshot of the participant's own progress. No answer data is needed.
create function public.game_reentry(p_room_id uuid, p_session_hash bytea) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('destination', case
    when r.status = 'revealed' then 'results'
    when r.status = 'playing' then case when exists (
      select from public.guesses g where g.room_id = r.id and g.guesser_id = p.id
    ) then 'waiting' else 'activity' end
    when exists (
      select from public.profiles pr where pr.room_id = r.id and pr.participant_id = p.id
    ) then 'lobby'
    else 'profile'
  end)
  from public.rooms r
  join public.participants p on p.room_id = r.id
  where r.id = p_room_id and p.session_hash = p_session_hash
$$;

revoke execute on function public.game_create_room(text, bigint, bytea),
  public.game_invite(text), public.game_join_room(uuid, text, bytea, bytea),
  public.game_reentry(uuid, bytea) from public, anon, authenticated;
grant execute on function public.game_create_room(text, bigint, bytea),
  public.game_invite(text), public.game_join_room(uuid, text, bytea, bytea),
  public.game_reentry(uuid, bytea) to service_role;
