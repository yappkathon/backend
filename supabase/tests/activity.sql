-- PRD 07–11. Isolated local PostgreSQL 17 only. 4인 방: a ↔ b 상호 배정, 방장 h → c → h.
begin;
set local plpgsql.check_asserts = on;

create function pg_temp.expect(code text, statement text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when raise_exception then
    if sqlerrm = code then return; end if;
    raise;
  end;
  raise exception 'expected %, but succeeded: %', code, statement;
end;
$$;

do $$
declare
  browser text;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(browser, 'public.game_send_questions(uuid,bytea,text[])', 'execute');
    assert not has_function_privilege(browser, 'public.game_send_answers(uuid,bytea,text[])', 'execute');
    assert not has_function_privilege(browser, 'public.game_register_gift(uuid,bytea,text,text,boolean)', 'execute');
    assert not has_function_privilege(
      browser, 'public.game_recommend_input(uuid,bytea,bigint,bigint,integer,integer)', 'execute');
    assert not has_table_privilege(browser, 'public.recommend_calls', 'select');
  end loop;
end;
$$;

insert into public.rooms (id, invite_code, budget, status)
values ('10000000-0000-0000-0000-000000000000', 'ACT001', 20000, 'playing');
insert into public.participants (room_id, id, nickname, is_host, session_hash) values
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', '하린', true, '\xa1'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', '민지', false, '\xa2'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3', '수현', false, '\xa3'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a4', '지호', false, '\xa4');
insert into public.profiles (room_id, participant_id, likes, habits, avoid)
select '10000000-0000-0000-0000-000000000000', id, '커피 ' || right(id::text, 2), '늦잠', '향이 강한 제품'
from public.participants where room_id = '10000000-0000-0000-0000-000000000000';
-- 민지(a2) ↔ 수현(a3) 상호 배정, 방장 하린(a1) → 지호(a4) → 하린
insert into public.assignments (room_id, giver_id, receiver_id, role) values
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3', 'good'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2', 'anti'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4', 'anti'),
  ('10000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a1', 'good');

set local role service_role;

do $$
declare
  room constant uuid := '10000000-0000-0000-0000-000000000000';
  me jsonb;
  input jsonb;
  q text[] := array['주말엔 보통 뭐 해!!', '혼자 살면서 생긴 이상한 습관 있어?!', '크리스마스에 제일 자주 하는 말은?!'];
  ans text[] := array['카페 투어해', '알람 열 개 맞춰', '한 시간만 더'];
begin
  -- 08: 세션 없음, 잘못된 입력, 한 번만 저장
  perform pg_temp.expect('session_required', format(
    'select public.game_send_questions(%L, %L, %L)', room, '\xff'::bytea, q));
  perform pg_temp.expect('bad_request', format(
    'select public.game_send_questions(%L, %L, %L)', room, '\xa2'::bytea, array['a', ' ', 'c']));
  perform pg_temp.expect('bad_request', format(
    'select public.game_send_questions(%L, %L, %L)', room, '\xa2'::bytea, array['a', 'b']));
  assert public.game_send_questions(room, '\xa2', q) = '{"sent": true}';
  perform pg_temp.expect('already_submitted', format(
    'select public.game_send_questions(%L, %L, %L)', room, '\xa2'::bytea, q));

  -- 받은 사람(수현)은 질문 원문만 보고 보낸 사람을 알 수 없다(D2, 상호 배정)
  me := public.game_room_me(room, '\xa3');
  assert me -> 'incoming' = jsonb_build_object('questions', to_jsonb(q), 'answered', false), me::text;
  assert me -> 'outgoing' ->> 'questions' is null;

  -- 09: 질문이 오기 전 답변은 거절(방장 하린의 산타 지호는 아직 질문 전)
  perform pg_temp.expect('questions_pending', format(
    'select public.game_send_answers(%L, %L, %L)', room, '\xa1'::bytea, ans));
  assert public.game_send_answers(room, '\xa3', ans) = '{"answered": true}';
  perform pg_temp.expect('already_submitted', format(
    'select public.game_send_answers(%L, %L, %L)', room, '\xa3'::bytea, ans));

  -- 답변은 질문을 보낸 산타(민지)에게만 전달된다. 제삼자(방장)는 볼 수 없다.
  me := public.game_room_me(room, '\xa2');
  assert me -> 'outgoing' -> 'answers' = to_jsonb(ans), me::text;
  assert me -> 'incoming' ->> 'questions' is null;
  me := public.game_room_me(room, '\xa3');
  assert (me -> 'incoming' ->> 'answered')::boolean;
  assert me -> 'outgoing' ->> 'answers' is null;
  me := public.game_room_me(room, '\xa1');
  assert me -> 'outgoing' ->> 'questions' is null and me -> 'incoming' ->> 'questions' is null, me::text;

  -- 10: 답변 전 추천 거절, 범위 밖 예산 거절
  perform pg_temp.expect('answers_pending', format(
    'select public.game_recommend_input(%L, %L, 5000, 1000000, 10, 300)', room, '\xa3'::bytea));
  perform pg_temp.expect('unsupported_budget', format(
    'select public.game_recommend_input(%L, %L, 30000, 1000000, 10, 300)', room, '\xa2'::bytea));
  assert (select count(*) from public.recommend_calls) = 0;

  -- 상대 취향·문답 세 쌍·역할·예산만 넘기고 닉네임은 넘기지 않는다
  input := public.game_recommend_input(room, '\xa2', 5000, 1000000, 2, 300);
  assert input ->> 'role' = 'good' and (input ->> 'budget')::bigint = 20000, input::text;
  assert input -> 'profile' ->> 'likes' = '커피 a3', input::text;
  assert jsonb_array_length(input -> 'answers') = 3;
  assert input -> 'answers' -> 0 = jsonb_build_object('question', q[1], 'answer', ans[1]), input::text;
  assert input -> 'answers' -> 2 ->> 'answer' = ans[3];
  assert position('민지' in input::text) = 0 and position('수현' in input::text) = 0, input::text;

  -- 공유 호출량 제한: 참여자별, 방 전체
  perform public.game_recommend_input(room, '\xa2', 5000, 1000000, 2, 300);
  perform pg_temp.expect('rate_limited', format(
    'select public.game_recommend_input(%L, %L, 5000, 1000000, 2, 300)', room, '\xa2'::bytea));
  perform pg_temp.expect('rate_limited', format(
    'select public.game_recommend_input(%L, %L, 5000, 1000000, 10, 2)', room, '\xa2'::bytea));
  assert (select count(*) from public.recommend_calls) = 2;

  -- 11: 문답 없이도 선물 등록(지호), 빈 입력 거절, 한 번만 저장
  perform pg_temp.expect('bad_request', format(
    'select public.game_register_gift(%L, %L, %L, %L, false)', room, '\xa4'::bytea, ' ', '이유'));
  perform pg_temp.expect('bad_request', format(
    'select public.game_register_gift(%L, %L, %L, %L, null)', room, '\xa4'::bytea, '선물', '이유'));
  assert public.game_register_gift(room, '\xa4', '소리 안 나는 알람', '열한 번째 알람이에요', false)
    = '{"giftRegistered": true}';
  perform pg_temp.expect('already_submitted', format(
    'select public.game_register_gift(%L, %L, %L, %L, true)', room, '\xa4'::bytea, '다른 선물', '이유'));
  assert (public.game_room_me(room, '\xa4') ->> 'giftRegistered')::boolean;

  -- 선물 등록 후에는 추천을 다시 부르지 않는다
  assert public.game_register_gift(room, '\xa2', '침대용 폰 거치대', '누워서 보기 좋아요', true)
    = '{"giftRegistered": true}';
  perform pg_temp.expect('already_submitted', format(
    'select public.game_recommend_input(%L, %L, 5000, 1000000, 10, 300)', room, '\xa2'::bytea));
end;
$$;

-- 추첨 전·공개 후에는 모든 쓰기를 거절한다
reset role;
update public.rooms set status = 'revealed', revealed_at = now() where id = '10000000-0000-0000-0000-000000000000';
set local role service_role;

do $$
declare
  room constant uuid := '10000000-0000-0000-0000-000000000000';
  q text[] := array['하나', '둘', '셋'];
begin
  perform pg_temp.expect('wrong_phase', format(
    'select public.game_send_questions(%L, %L, %L)', room, '\xa1'::bytea, q));
  perform pg_temp.expect('wrong_phase', format(
    'select public.game_send_answers(%L, %L, %L)', room, '\xa2'::bytea, q));
  perform pg_temp.expect('wrong_phase', format(
    'select public.game_register_gift(%L, %L, %L, %L, false)', room, '\xa1'::bytea, '선물', '이유'));
end;
$$;

rollback;
