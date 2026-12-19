-- PRD 13 · D5. Run after game_tables, room_profile and reveal on a local DB.
begin;

do $$
begin
  if has_function_privilege('anon', 'public.game_reveal_room(uuid,bytea)', 'execute')
     or has_function_privilege('authenticated', 'public.game_reveal_room(uuid,bytea)', 'execute')
  then raise exception 'Browser can reveal a room directly'; end if;
end;
$$;

set local role service_role;

do $$
declare
  room uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  state jsonb;
  stamp timestamptz;
begin
  insert into public.rooms (id, invite_code, budget) values (room, 'REVEAL13', 20000), (other, 'OTHER13', 1);
  insert into public.participants (room_id, id, nickname, session_hash, is_host) values
    (room, a, '민지', 'host', true), (room, b, '수현', 'guest', false), (room, c, '지호', 'third', false),
    (other, a, '민지', 'other', true);
  begin
    perform public.game_reveal_room(room, 'host');
    raise exception 'Reveal before draw';
  exception when raise_exception then
    if sqlerrm <> 'wrong_phase' then raise; end if;
  end;

  insert into public.assignments values (room,a,b,'good'), (room,b,c,'anti'), (room,c,a,'good');
  update public.rooms set status = 'playing' where id = room;
  insert into public.gifts values (room,a,'책','추천',false), (room,b,'차','추천',false);
  insert into public.guesses values (room,a,c,'good'), (room,b,a,'anti');
  begin
    perform public.game_reveal_room(room, 'host');
    raise exception 'Reveal with a missing gift';
  exception when raise_exception then
    if sqlerrm <> 'reveal_pending' then raise; end if;
  end;
  insert into public.gifts values (room,c,'잔','추천',false);
  begin
    perform public.game_reveal_room(room, 'host');
    raise exception 'Reveal with a missing guess';
  exception when raise_exception then
    if sqlerrm <> 'reveal_pending' then raise; end if;
  end;

  -- D5: absence does not reduce the roster. No per-member guess flags.
  state := public.game_get_room(room, 'host');
  if state->>'status' is distinct from 'playing'
    or state->'counts' is distinct from '{"participants":3,"profiles":0,"gifts":3,"guesses":2}'::jsonb
    or exists (
      select from jsonb_array_elements(state->'participants') as t(member)
      where member - array['id','nickname','profileComplete','giftRegistered'] <> '{}'::jsonb
    )
  then raise exception 'Leaked personal information or invalid counts'; end if;

  insert into public.guesses values (room,c,b,'anti');
  begin
    perform public.game_reveal_room(room, 'other');
    raise exception 'Cross-room reveal';
  exception when raise_exception then
    if sqlerrm <> 'session_required' then raise; end if;
  end;
  begin
    perform public.game_reveal_room(room, 'guest');
    raise exception 'Guest reveal';
  exception when raise_exception then
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
  if public.game_get_room(room, 'guest')->>'status' is distinct from 'ready_to_reveal'
  then raise exception 'Should wait for host'; end if;

  if public.game_reveal_room(room, 'host') is distinct from '{"status":"revealed"}'::jsonb
  then raise exception 'Reveal must return only the room status'; end if;
  select revealed_at into stamp from public.rooms where id = room;
  if stamp is null or public.game_get_room(room, 'third')->>'status' is distinct from 'revealed'
    or exists (select from public.participants where room_id = room and confirmed_at is not null)
    or exists (select from public.rooms where id = other and status <> 'waiting')
  then raise exception 'Invalid public or personal state after reveal'; end if;
  begin
    perform public.game_reveal_room(room, 'host');
    raise exception 'Duplicate reveal succeeded';
  exception when raise_exception then
    if sqlerrm <> 'wrong_phase' then raise; end if;
  end;
  if (select revealed_at from public.rooms where id = room) is distinct from stamp
  then raise exception 'Reveal timestamp changed'; end if;
end;
$$;

rollback;
