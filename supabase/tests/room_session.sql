-- PRD 01–03 and D1 (05, 04, 07, 13, 14). Local PostgreSQL only.
begin;

do $$
declare
  browser text;
  signature text;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    foreach signature in array array[
      'public.game_create_room(text,bigint,bytea)', 'public.game_invite(text)',
      'public.game_join_room(uuid,text,bytea,bytea)', 'public.game_reentry(uuid,bytea)'
    ] loop
      if has_function_privilege(browser, signature, 'execute') then
        raise exception 'Unexpected access by % to %', browser, signature;
      end if;
    end loop;
  end loop;
end;
$$;

set local role service_role;
do $$
declare
  host jsonb := public.game_create_room('민지', 1, 'a');
  other jsonb := public.game_create_room('민지', 9007199254740991, 'b');
  room uuid := (host->>'roomId')::uuid;
  other_room uuid := (other->>'roomId')::uuid;
  host_id uuid := (host->>'participantId')::uuid;
  guest jsonb;
  guest_id uuid;
  result jsonb;
  count_before bigint;
begin
  -- Host failure rolls back the room. The same nickname in separate rooms is OK.
  select count(*) into count_before from public.rooms;
  begin
    perform public.game_create_room(' ', 1, 'invalid');
    raise exception 'Invalid host accepted';
  exception when check_violation then null;
  end;
  if (select count(*) from public.rooms) <> count_before then
    raise exception 'Orphaned room after failed host insert';
  end if;
  if public.game_invite(host->>'inviteCode') is distinct from jsonb_build_object(
      'roomId', room, 'status', 'waiting', 'budget', 1, 'hostNickname', '민지', 'participantCount', 1
    ) then raise exception 'Wrong invitation'; end if;
  if public.game_invite('missing') is not null or public.game_reentry(room, 'b') is not null
    or public.game_reentry(other_room, 'a') is not null then
    raise exception 'Unknown invite or foreign cookie accepted';
  end if;

  -- 03. No nickname recovery without the original hash.
  begin
    perform public.game_join_room(room, '민지', null, 'new');
    raise exception 'Duplicate nickname accepted';
  exception when raise_exception then
    if sqlerrm <> 'nickname_taken' then raise; end if;
  end;
  guest := public.game_join_room(room, '수현', 'invalid', 'c');
  guest_id := (guest->>'participantId')::uuid;
  if guest->>'created' is distinct from 'true' or guest_id is null then raise exception 'Guest missing'; end if;
  result := public.game_join_room(room, '다른 이름', 'c', 'new');
  if result is distinct from jsonb_build_object('roomId', room, 'participantId', guest_id, 'created', false)
    or public.game_reentry(room, 'new') is not null then raise exception 'Repeated join changed identity'; end if;

  -- D1. Simulate writes performed by later features.
  insert into public.profiles values (room, guest_id, '차', '산책', '없음');
  if public.game_reentry(room, 'a') is distinct from '{"destination":"profile"}'::jsonb
    or public.game_reentry(room, 'c') is distinct from '{"destination":"lobby"}'::jsonb then
    raise exception 'Wrong waiting destination';
  end if;
  update public.rooms set status = 'playing' where id = room;
  begin
    perform public.game_join_room(room, '새 친구', null, 'new');
    raise exception 'Late join accepted';
  exception when raise_exception then
    if sqlerrm <> 'room_closed' then raise; end if;
  end;
  insert into public.assignments values (room, guest_id, host_id, 'good');
  insert into public.gifts values (room, guest_id, '커피', '좋아해서', false);
  insert into public.guesses values (room, guest_id, host_id, 'good');
  if public.game_reentry(room, 'a') is distinct from '{"destination":"activity"}'::jsonb
    or public.game_reentry(room, 'c') is distinct from '{"destination":"waiting"}'::jsonb then
    raise exception 'Wrong playing destination';
  end if;
  update public.rooms set status = 'revealed', revealed_at = now() where id = room;
  if public.game_reentry(room, 'a') is distinct from '{"destination":"results"}'::jsonb
    or public.game_reentry(other_room, 'b') is distinct from '{"destination":"profile"}'::jsonb then
    raise exception 'Cross-room state leak';
  end if;
  result := public.game_join_room(room, '수현', 'a', 'new');
  if result is distinct from jsonb_build_object('roomId', room, 'participantId', host_id, 'created', false)
    or (public.game_invite(host->>'inviteCode')->>'participantCount') is distinct from '2'
    or (public.game_invite(other->>'inviteCode')->>'participantCount') is distinct from '1' then
    raise exception 'D1 changed membership after reveal';
  end if;
end;
$$;

rollback;
