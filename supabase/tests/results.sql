-- PRD 14 · D1, D5, V4. Only run against an isolated DB after game_tables and results.
begin;

do $$
begin
  if has_function_privilege('anon', 'public.game_results(uuid,bytea,boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.game_results(uuid,bytea,boolean)', 'execute')
  then raise exception 'Browser roles may not call game_results'; end if;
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
  d uuid := gen_random_uuid();
  confirm boolean;
  sample record;
  first_stage jsonb;
  expected jsonb;
  original timestamptz;
begin
  insert into public.rooms (id, invite_code, budget, status) values
    (room, 'TEST14', 20000, 'playing'), (other, 'OTHER14', 1, 'waiting');
  insert into public.participants (room_id, id, nickname, session_hash, is_host) values
    (room, a, '민지', 'first', true), (room, b, '수현', 'second', false),
    (room, c, '도윤', 'third', false), (room, d, '하린', 'fourth', false),
    (other, a, '다른 방', 'other', true);
  insert into public.assignments values
    (room, a, b, 'good'), (room, b, c, 'anti'), (room, c, d, 'anti'), (room, d, a, 'good');
  insert into public.gifts values
    (room, a, '책', '이유1', false), (room, b, '시계', '이유2', false),
    (room, c, '잔', '이유3', false), (room, d, '접시', '이유4', false);
  insert into public.guesses values
    (room, a, c, 'anti'), (room, b, a, 'good'), (room, c, b, 'good'), (room, d, b, 'anti');

  foreach confirm in array array[false, true] loop
    begin
      perform public.game_results(room, 'first', confirm);
      raise exception 'Results were accessible before room reveal';
    exception when raise_exception then
      if sqlerrm <> 'wrong_phase' then raise; end if;
    end;
  end loop;

  update public.rooms set status = 'revealed', revealed_at = now() where id = room;
  foreach confirm in array array[false, true] loop
    begin
      perform public.game_results(room, 'other', confirm);
      raise exception 'Cross-room session accepted';
    exception when raise_exception then
      if sqlerrm <> 'session_required' then raise; end if;
    end;
  end loop;

  -- Each unconfirmed recipient stays at the exact allowlist even after someone else confirms.
  for sample in select * from (values
    ('first', '접시', '이유4', '도윤', 'anti', '하린', 'good', false, false, '완벽하게 속았네요!'),
    ('second', '책', '이유1', '민지', 'good', '민지', 'good', true, true, '둘 다 맞혔어요!'),
    ('third', '시계', '이유2', '수현', 'good', '수현', 'anti', true, false, '정체만 맞혔어요!'),
    ('fourth', '잔', '이유3', '수현', 'anti', '도윤', 'anti', false, true, '역할만 맞혔어요!')
  ) as t(token, present, reason, guessed_name, guessed_role, actual_name, actual_role, identity_ok, role_ok, message)
  loop
    first_stage := jsonb_build_object(
      'stage', 'gift', 'gift', jsonb_build_object('name', sample.present),
      'guess', jsonb_build_object('nickname', sample.guessed_name, 'role', sample.guessed_role)
    );
    if public.game_results(room, sample.token::bytea, false) is distinct from first_stage
      or public.game_results(room, sample.token::bytea, false) is distinct from first_stage
    then raise exception 'Gift disclosure or independent stage mismatch for %', sample.token; end if;

    expected := first_stage || jsonb_build_object(
      'stage', 'answer', 'gift', jsonb_build_object('name', sample.present, 'reason', sample.reason),
      'actualSanta', jsonb_build_object('nickname', sample.actual_name, 'role', sample.actual_role),
      'identityCorrect', sample.identity_ok, 'roleCorrect', sample.role_ok, 'message', sample.message
    );
    if public.game_results(room, sample.token::bytea, true) is distinct from expected
    then raise exception 'Wrong incoming gift or score for %', sample.token; end if;

    -- A transaction's now() is constant. Use an earlier timestamp to catch rewrites.
    update public.participants set confirmed_at = now() - interval '1 minute'
    where room_id = room and session_hash = sample.token::bytea and confirmed_at is not null
    returning confirmed_at into original;
    if original is null or public.game_results(room, sample.token::bytea, false) is distinct from expected
      or public.game_results(room, sample.token::bytea, true) is distinct from expected
    then raise exception 'Confirmation did not persist for %', sample.token; end if;
    if (select confirmed_at from public.participants where room_id = room and session_hash = sample.token::bytea)
      is distinct from original then raise exception 'Repeated confirmation changed timestamp'; end if;
  end loop;

  if exists (select from public.participants where room_id = other and confirmed_at is not null)
  then raise exception 'Another room was updated'; end if;
end;
$$;
rollback;
