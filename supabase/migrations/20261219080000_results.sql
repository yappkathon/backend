-- PRD 14. The host reveals the room, each recipient confirms only their own Santa.
create function public.game_results(p_room_id uuid, p_session_hash bytea, p_confirm boolean)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  player uuid;
  phase text;
  result jsonb;
begin
  select me.id, room.status into player, phase
  from public.participants me
  join public.rooms room on room.id = me.room_id
  where me.room_id = p_room_id and me.session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'revealed' then raise exception 'wrong_phase'; end if;

  -- Revealed is terminal. A concurrent confirmation waits on this participant
  -- and rechecks the NULL condition, preserving the original timestamp.
  if p_confirm then
    update public.participants set confirmed_at = now()
    where room_id = p_room_id and id = player and confirmed_at is null;
  end if;

  select jsonb_build_object(
    'stage', case when me.confirmed_at is null then 'gift' else 'answer' end,
    'guess', jsonb_build_object('nickname', guessed.nickname, 'role', guess.guessed_role),
    'gift', jsonb_build_object('name', gift.name) ||
      case when me.confirmed_at is null then '{}'::jsonb
           else jsonb_build_object('reason', gift.reason) end
  ) || case when me.confirmed_at is null then '{}'::jsonb else jsonb_build_object(
    'actualSanta', jsonb_build_object('nickname', santa.nickname, 'role', incoming.role),
    'identityCorrect', guess.guessed_santa_id = incoming.giver_id,
    'roleCorrect', guess.guessed_role = incoming.role,
    'message', case
      when guess.guessed_santa_id = incoming.giver_id and guess.guessed_role = incoming.role then '둘 다 맞혔어요!'
      when guess.guessed_santa_id = incoming.giver_id then '정체만 맞혔어요!'
      when guess.guessed_role = incoming.role then '역할만 맞혔어요!'
      else '완벽하게 속았네요!'
    end
  ) end into result
  from public.participants me
  join public.assignments incoming on incoming.room_id = me.room_id and incoming.receiver_id = me.id
  join public.participants santa on santa.room_id = me.room_id and santa.id = incoming.giver_id
  join public.gifts gift on gift.room_id = me.room_id and gift.giver_id = incoming.giver_id
  join public.guesses guess on guess.room_id = me.room_id and guess.guesser_id = me.id
  join public.participants guessed on guessed.room_id = me.room_id and guessed.id = guess.guessed_santa_id
  where me.room_id = p_room_id and me.id = player;

  if not found then raise exception 'internal'; end if;
  return result;
end;
$$;

revoke execute on function public.game_results(uuid, bytea, boolean) from public, anon, authenticated;
grant execute on function public.game_results(uuid, bytea, boolean) to service_role;
