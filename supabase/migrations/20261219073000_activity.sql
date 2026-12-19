-- PRD 08–11. 문답·선물 저장과 방별 추천 입력.
-- 방 행을 공유 잠금해 추첨·공개 요청과 겹치지 않게 한다. D4 중복 제출은 기본 키로 한 건만 남긴다.

create function public.game_send_questions(p_room_id uuid, p_session_hash bytea, p_questions text[])
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  me uuid;
begin
  select status into phase from public.rooms where id = p_room_id for share;
  select id into me from public.participants where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;
  if not exists (select from public.assignments where room_id = p_room_id and giver_id = me) then
    raise exception 'wrong_phase';
  end if;
  if not coalesce(public.game_valid_triple(p_questions), false) then raise exception 'bad_request'; end if;

  insert into public.exchanges (room_id, giver_id, questions) values (p_room_id, me, p_questions)
  on conflict do nothing;
  if not found then raise exception 'already_submitted'; end if;
  return jsonb_build_object('sent', true);
end;
$$;

-- 답변은 나에게 질문을 보낸 산타의 문답 행에만 저장한다. 산타가 누구인지는 응답에 담지 않는다(D2).
create function public.game_send_answers(p_room_id uuid, p_session_hash bytea, p_answers text[])
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  me uuid;
  santa uuid;
begin
  select status into phase from public.rooms where id = p_room_id for share;
  select id into me from public.participants where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;
  select giver_id into santa from public.assignments where room_id = p_room_id and receiver_id = me;
  if not found then raise exception 'wrong_phase'; end if;
  if not coalesce(public.game_valid_triple(p_answers), false) then raise exception 'bad_request'; end if;

  update public.exchanges set answers = p_answers
  where room_id = p_room_id and giver_id = santa and answers is null;
  if found then return jsonb_build_object('answered', true); end if;
  if exists (select from public.exchanges where room_id = p_room_id and giver_id = santa) then
    raise exception 'already_submitted';
  end if;
  raise exception 'questions_pending';
end;
$$;

-- 문답이나 추천이 없어도 등록할 수 있다. 추천 이유는 화면에서 복사하지 않고 직접 쓴 이유만 받는다.
create function public.game_register_gift(
  p_room_id uuid, p_session_hash bytea, p_name text, p_reason text, p_from_candidate boolean
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  me uuid;
begin
  select status into phase from public.rooms where id = p_room_id for share;
  select id into me from public.participants where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;
  if not exists (select from public.assignments where room_id = p_room_id and giver_id = me) then
    raise exception 'wrong_phase';
  end if;
  if coalesce(public.game_trim(p_name), '') = '' or coalesce(public.game_trim(p_reason), '') = ''
    or p_from_candidate is null then
    raise exception 'bad_request';
  end if;

  insert into public.gifts (room_id, giver_id, name, reason, from_candidate)
  values (p_room_id, me, p_name, p_reason, p_from_candidate)
  on conflict do nothing;
  if not found then raise exception 'already_submitted'; end if;
  return jsonb_build_object('giftRegistered', true);
end;
$$;

-- #22 운영용 공유 호출량 제한. 서버 인스턴스가 여러 개여도 같은 기록을 센다.
create table public.recommend_calls (
  room_id uuid not null,
  giver_id uuid not null,
  called_at timestamptz not null default now(),
  foreign key (room_id, giver_id) references public.assignments (room_id, giver_id)
);
create index recommend_calls_called_at on public.recommend_calls (called_at);
create index recommend_calls_giver on public.recommend_calls (room_id, giver_id, called_at);

alter table public.recommend_calls enable row level security;
revoke all on public.recommend_calls from public, anon, authenticated, service_role;
grant select, insert on public.recommend_calls to service_role;

-- 모델 호출 전에 거절할 조건을 모두 확인하고, 통과하면 호출 한 건을 기록한 뒤 입력을 돌려준다.
-- 닉네임과 세션 정보는 담지 않는다. 범위·한도 값은 서버 코드가 넘긴다.
create function public.game_recommend_input(
  p_room_id uuid, p_session_hash bytea,
  p_budget_min bigint, p_budget_max bigint, p_giver_hourly integer, p_total_hourly integer
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  phase text;
  room_budget bigint;
  me uuid;
  my_role text;
  target uuid;
  sent text[];
  received text[];
  result jsonb;
begin
  select status, budget into phase, room_budget from public.rooms where id = p_room_id for share;
  select id into me from public.participants where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;
  select role, receiver_id into my_role, target from public.assignments
  where room_id = p_room_id and giver_id = me;
  if not found then raise exception 'wrong_phase'; end if;
  if exists (select from public.gifts where room_id = p_room_id and giver_id = me) then
    raise exception 'already_submitted';
  end if;
  select questions, answers into sent, received from public.exchanges where room_id = p_room_id and giver_id = me;
  if received is null then raise exception 'answers_pending'; end if;
  if room_budget not between p_budget_min and p_budget_max then raise exception 'unsupported_budget'; end if;

  if (select count(*) from public.recommend_calls
      where room_id = p_room_id and giver_id = me and called_at > now() - interval '1 hour') >= p_giver_hourly
    or (select count(*) from public.recommend_calls where called_at > now() - interval '1 hour') >= p_total_hourly then
    raise exception 'rate_limited';
  end if;
  insert into public.recommend_calls (room_id, giver_id) values (p_room_id, me);

  select jsonb_build_object(
    'role', my_role,
    'budget', room_budget,
    'profile', jsonb_build_object('likes', p.likes, 'habits', p.habits, 'avoid', p.avoid),
    'answers', (
      select jsonb_agg(jsonb_build_object('question', q, 'answer', a) order by i)
      from unnest(sent, received) with ordinality as t(q, a, i)
    )
  ) into result
  from public.profiles p where p.room_id = p_room_id and p.participant_id = target;
  return result;
end;
$$;

revoke execute on function
  public.game_send_questions(uuid, bytea, text[]),
  public.game_send_answers(uuid, bytea, text[]),
  public.game_register_gift(uuid, bytea, text, text, boolean),
  public.game_recommend_input(uuid, bytea, bigint, bigint, integer, integer)
  from public, anon, authenticated;
grant execute on function
  public.game_send_questions(uuid, bytea, text[]),
  public.game_send_answers(uuid, bytea, text[]),
  public.game_register_gift(uuid, bytea, text, text, boolean),
  public.game_recommend_input(uuid, bytea, bigint, bigint, integer, integer)
  to service_role;
