-- PRD 12, D1, D4. Run after migrations on an isolated local DB.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  browser text;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(browser, 'public.game_submit_guess(uuid,bytea,uuid,text)', 'execute');
  end loop;
end;
$$;

set local role service_role;
do $$
declare
  room uuid;
  other_room uuid;
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  before_guess jsonb;
begin
  insert into public.rooms(invite_code, budget) values ('GUESS12', 10000) returning id into room;
  insert into public.rooms(invite_code, budget) values ('GUESSOTHER', 10000) returning id into other_room;
  insert into public.participants(room_id, id, nickname, is_host, session_hash) values
    (room, a, 'A', true, 'A'), (room, b, 'B', false, 'B'),
    (room, c, 'C', false, 'C'), (other_room, d, 'D', true, 'D');
  begin
    perform public.game_submit_guess(room, 'A', b, 'good');
    raise exception 'expected wrong_phase';
  exception when raise_exception then assert sqlerrm = 'wrong_phase'; end;
  update public.rooms set status = 'playing' where id = room;
  insert into public.assignments(room_id, giver_id, receiver_id, role) values
    (room, a, b, 'anti'), (room, b, c, 'good'), (room, c, a, 'good');
  insert into public.gifts(room_id, giver_id, name, reason, from_candidate) values
    (room, a, 'gift', 'reason', false), (room, b, 'gift2', 'reason2', false);

  begin
    perform public.game_submit_guess(room, 'D', a, 'good');
    raise exception 'expected session_required';
  exception when raise_exception then assert sqlerrm = 'session_required'; end;
  begin
    perform public.game_submit_guess(room, 'C', a, 'good');
    raise exception 'expected gift_required';
  exception when raise_exception then assert sqlerrm = 'gift_required'; end;
  begin
    perform public.game_submit_guess(room, 'A', a, 'anti');
    raise exception 'expected bad_request';
  exception when raise_exception then assert sqlerrm = 'bad_request'; end;
  begin
    perform public.game_submit_guess(room, 'A', d, 'good');
    raise exception 'expected bad_request';
  exception when raise_exception then assert sqlerrm = 'bad_request'; end;
  begin
    perform public.game_submit_guess(room, 'A', b, 'other');
    raise exception 'expected bad_request';
  exception when raise_exception then assert sqlerrm = 'bad_request'; end;
  assert not exists (select from public.guesses where room_id = room);

  -- No questions or answers are required. The host sees totals only.
  before_guess := public.game_room_me(room, 'A');
  assert public.game_submit_guess(room, 'B', c, 'anti') = '{"guessSubmitted":true}'::jsonb;
  assert public.game_room_me(room, 'A') = before_guess;
  assert public.game_room_me(room, 'B')->>'guessSubmitted' = 'true';
  assert public.game_get_room(room, 'A') #>> '{counts,guesses}' = '1';
  assert not exists (
    select from jsonb_array_elements(public.game_get_room(room, 'A')->'participants') p
    where p ?| array['guessedSantaId', 'guessedRole', 'guessSubmitted']
  );
  begin
    perform public.game_submit_guess(room, 'B', a, 'good');
    raise exception 'expected already_submitted';
  exception when raise_exception then assert sqlerrm = 'already_submitted'; end;
  assert exists (
    select from public.guesses where room_id = room and guesser_id = b
      and guessed_santa_id = c and guessed_role = 'anti'
  );

  insert into public.exchanges(room_id, giver_id, questions)
    values (room, c, array['  첫째!  ', '두 번째??', 'ㅎㅎ']);
  assert public.game_room_me(room, 'A')->'incoming' =
    '{"questions":["  첫째!  ","두 번째??","ㅎㅎ"],"answered":false}'::jsonb;
  assert public.game_submit_guess(room, 'A', b, 'good') = '{"guessSubmitted":true}'::jsonb;
  assert public.game_get_room(room, 'B') #>> '{counts,guesses}' = '2';
  update public.rooms set status = 'revealed', revealed_at = now() where id = room;
  begin
    perform public.game_submit_guess(room, 'B', a, 'anti');
    raise exception 'expected wrong_phase';
  exception when raise_exception then assert sqlerrm = 'wrong_phase'; end;
end;
$$;
rollback;
