-- PRD 04–06, 09, 12. Isolated local PostgreSQL 17 only.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  browser text;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(browser, 'public.game_draw_room(uuid,bytea)', 'execute');
    assert not has_function_privilege(browser, 'public.game_room_me(uuid,bytea)', 'execute');
  end loop;
end;
$$;

set local role service_role;

-- Reproduce the D2/D3 branch using this server's random() stream. No caller-
-- controlled seed or test-only function is added to the production RPC.
do $$
declare
  room uuid;
  a uuid := '00000000-0000-0000-0000-000000000001';
  b uuid := '00000000-0000-0000-0000-000000000002';
  c uuid := '00000000-0000-0000-0000-000000000003';
  d uuid := '00000000-0000-0000-0000-000000000004';
  seed double precision;
  rolls double precision[];
  first_draw jsonb;
  me jsonb;
begin
  insert into public.rooms(invite_code, budget) values ('DRAW04', 20000) returning id into room;
  insert into public.participants(room_id, id, nickname, is_host, session_hash) values
    (room, a, 'A', true, 'A'), (room, b, 'B', false, 'B');

  assert public.game_room_me(room, 'A') = '{
    "profile":null,"outgoing":null,"incoming":null,"giftRegistered":false,"guessSubmitted":false
  }'::jsonb;
  begin
    perform public.game_room_me(room, 'unknown');
    raise exception 'expected session_required';
  exception when raise_exception then assert sqlerrm = 'session_required'; end;
  begin
    perform public.game_draw_room(room, 'unknown');
    raise exception 'expected session_required';
  exception when raise_exception then assert sqlerrm = 'session_required'; end;
  begin
    perform public.game_draw_room(room, 'B');
    raise exception 'expected forbidden';
  exception when raise_exception then assert sqlerrm = 'forbidden'; end;
  begin
    perform public.game_draw_room(room, 'A');
    raise exception 'expected too_few_players';
  exception when raise_exception then assert sqlerrm = 'too_few_players'; end;

  insert into public.participants(room_id, id, nickname, session_hash) values
    (room, c, 'C', 'C'), (room, d, 'D', 'D');
  insert into public.profiles(room_id, participant_id, likes, habits, avoid)
    select room, id, nickname, 'coffee', 'none' from public.participants where room_id = room and id <> d;
  begin
    perform public.game_draw_room(room, 'A');
    raise exception 'expected profiles_pending';
  exception when raise_exception then assert sqlerrm = 'profiles_pending'; end;
  assert (select status from public.rooms where id = room) = 'waiting';
  assert not exists (select from public.assignments where room_id = room);
  insert into public.profiles(room_id, participant_id, likes, habits, avoid)
    values (room, d, 'D', 'coffee', 'none');

  -- Fisher–Yates swap indices [3,3,1] give A↔B and C↔D. Then all good,
  -- all anti, and finally three good. The next sample verifies exactly 15 draws.
  for i in 1..500000 loop
    seed := i / 500000.0;
    perform setseed(seed);
    if floor(random() * 4) <> 2 then continue; end if;
    if floor(random() * 3) <> 2 then continue; end if;
    if floor(random() * 2) <> 0 then continue; end if;
    rolls := array(select random() from generate_series(1, 13));
    if 0.5 > all(rolls[1:4]) and 0.5 <= all(rolls[5:8])
       and (select count(*) from unnest(rolls[9:12]) r where r < 0.5) = 3 then
      exit;
    end if;
  end loop;
  perform setseed(seed);
  assert public.game_draw_room(room, 'A') = '{"status":"playing"}'::jsonb;
  assert random() = rolls[13];
  assert (select status from public.rooms where id = room) = 'playing';
  assert (select array_agg(receiver_id order by giver_id) from public.assignments where room_id = room)
    = array[b, a, d, c];
  assert (select count(*) from public.assignments where room_id = room and role = 'good') = 3;
  select jsonb_agg(t order by giver_id) into first_draw from public.assignments t where room_id = room;
  begin
    perform public.game_draw_room(room, 'A');
    raise exception 'expected wrong_phase';
  exception when raise_exception then assert sqlerrm = 'wrong_phase'; end;
  assert first_draw = (select jsonb_agg(t order by giver_id) from public.assignments t where room_id = room);

  insert into public.exchanges(room_id, giver_id, questions, answers) values
    (room, a, array['1','2','3'], null),
    (room, b, array['안녕?!','두 번째', 'ㅎㅎ'], array['a','b','c']);
  me := public.game_room_me(room, 'A');
  assert me = jsonb_build_object(
    'profile', jsonb_build_object('likes','A','habits','coffee','avoid','none'),
    'outgoing', jsonb_build_object(
      'role', (select role from public.assignments where room_id = room and giver_id = a),
      'receiver', jsonb_build_object('nickname','B','profile',
        jsonb_build_object('likes','B','habits','coffee','avoid','none')),
      'questions', array['1','2','3'], 'answers', null
    ),
    'incoming', jsonb_build_object('questions', array['안녕?!','두 번째','ㅎㅎ'], 'answered', true),
    'giftRegistered', false, 'guessSubmitted', false
  );
  assert public.game_room_me(room, 'B') #> '{outgoing,answers}' = '["a","b","c"]'::jsonb;
  assert public.game_room_me(room, 'C') -> 'incoming' = '{"questions":null,"answered":false}'::jsonb;
  insert into public.gifts(room_id, giver_id, name, reason, from_candidate) values (room, a, 'gift', 'reason', false);
  insert into public.guesses(room_id, guesser_id, guessed_santa_id, guessed_role) values (room, a, c, 'anti');
  assert public.game_room_me(room, 'A') = me || '{"giftRegistered":true,"guessSubmitted":true}'::jsonb;
  assert public.game_room_me(room, 'B') ->> 'guessSubmitted' = 'false';
end;
$$;

rollback;
