-- PRD 04–05, 13. Isolated PostgreSQL after game_tables and room_profile.
begin;

do $$
declare
  browser text;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    if has_function_privilege(browser, 'public.game_get_room(uuid,bytea)', 'execute')
       or has_function_privilege(browser, 'public.game_save_profile(uuid,bytea,text,text,text)', 'execute')
    then raise exception 'Browser role % can execute a game RPC', browser; end if;
  end loop;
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
  bad text;
begin
  insert into public.rooms (id, invite_code, budget)
    values (room, 'TEST04', 20000), (other, 'OTHER04', 1);
  insert into public.participants (room_id, id, nickname, session_hash, is_host) values
    (room, b, '수현', 'guest', false),
    (room, a, '민지', 'host', true),
    (other, a, '지호', 'other', true);

  -- 04: a hash from another room never authenticates, even with the same participant ID.
  begin
    perform public.game_get_room(room, 'other');
    raise exception 'Cross-room read succeeded';
  exception when raise_exception then
    if sqlerrm <> 'session_required' then raise; end if;
  end;
  begin
    perform public.game_save_profile(room, 'other', '책', '운동', '없음');
    raise exception 'Cross-room write succeeded';
  exception when raise_exception then
    if sqlerrm <> 'session_required' then raise; end if;
  end;

  state := public.game_get_room(room, 'host');
  if state->>'inviteCode' is distinct from 'TEST04' or state#>>'{participants,0,nickname}' is distinct from '민지'
    or state->'counts' is distinct from '{"participants":2,"profiles":0,"gifts":0,"guesses":0}'::jsonb
  then raise exception 'Incorrect initial host response'; end if;

  -- 05: blank and overlong inputs fail. Repeat saves replace the same profile.
  foreach bad in array array[null, '', E'\t\u3000\n', repeat('가', 201)] loop
    begin
      perform public.game_save_profile(room, 'guest', '책', bad, '없음');
      raise exception 'Invalid field accepted';
    exception when raise_exception then
      if sqlerrm <> 'bad_request' then raise; end if;
    end;
  end loop;
  if public.game_save_profile(room, 'guest', '책', '산책', '없음') is distinct from '{"profileComplete":true}'::jsonb
  then raise exception 'Unexpected save response'; end if;
  perform public.game_save_profile(room, 'guest', ' 음악 ', '독서', '없음');
  if not exists (
    select from public.profiles where room_id = room and participant_id = b
      and likes = '음악' and habits = '독서' and avoid = '없음'
  ) then raise exception 'Profile edit failed'; end if;

  -- Exact allowlist prevents leaks of other members' preferences and invite codes.
  state := public.game_get_room(room, 'guest');
  if state is distinct from jsonb_build_object(
    'roomId', room, 'status', 'waiting', 'budget', 20000,
    'me', jsonb_build_object('id', b, 'isHost', false),
    'counts', jsonb_build_object('participants', 2, 'profiles', 1, 'gifts', 0, 'guesses', 0),
    'participants', jsonb_build_array(
      jsonb_build_object('id', a, 'nickname', '민지', 'profileComplete', false, 'giftRegistered', false),
      jsonb_build_object('id', b, 'nickname', '수현', 'profileComplete', true, 'giftRegistered', false)
    )
  ) then raise exception 'Unexpected roster fields or counts'; end if;

  insert into public.participants (room_id, id, nickname, session_hash) values (room, c, '하은', 'third');
  perform public.game_save_profile(room, 'host', '책', '영화', '없음');
  if public.game_get_room(room, 'host')->'counts' is distinct from
    '{"participants":3,"profiles":2,"gifts":0,"guesses":0}'::jsonb
  then raise exception 'A pending profile was counted'; end if;
  perform public.game_save_profile(room, 'third', '여행', '산책', '없음');
  update public.rooms set status = 'playing' where id = room;
  begin
    perform public.game_save_profile(room, 'guest', '수정', '불가', '없음');
    raise exception 'Post-draw edit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'wrong_phase' then raise; end if;
  end;

  -- 13: individual gifts are visible, individual guesses never are.
  insert into public.assignments values (room, a, b, 'good'), (room, b, c, 'anti'), (room, c, a, 'good');
  insert into public.gifts values (room, a, '책', '추천', false), (room, b, '차', '추천', false), (room, c, '잔', '추천', false);
  insert into public.guesses values (room, a, c, 'good');
  state := public.game_get_room(room, 'host');
  if state->>'status' is distinct from 'playing'
    or state->'counts' is distinct from '{"participants":3,"profiles":3,"gifts":3,"guesses":1}'::jsonb
    or exists (
      select from jsonb_array_elements(state->'participants') as t(member)
      where member - array['id','nickname','profileComplete','giftRegistered'] <> '{}'::jsonb
        or member->'giftRegistered' is distinct from 'true'::jsonb
    )
  then raise exception 'Unexpected playing response'; end if;
  insert into public.guesses values (room, b, a, 'good'), (room, c, b, 'anti');
  if public.game_get_room(room, 'guest')->>'status' is distinct from 'ready_to_reveal'
  then raise exception 'Expected ready_to_reveal'; end if;
  update public.rooms set status = 'revealed', revealed_at = now() where id = room;
  if public.game_get_room(room, 'guest')->>'status' is distinct from 'revealed'
  then raise exception 'Reveal state overwritten'; end if;
end;
$$;

rollback;
