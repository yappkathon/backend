-- PRD 12. Lock against reveal, but allow other players to submit concurrently.
create function public.game_submit_guess(
  p_room_id uuid, p_session_hash bytea, p_guessed_santa_id uuid, p_guessed_role text
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  me uuid;
  phase text;
begin
  select p.id, r.status into me, phase
    from public.participants p join public.rooms r on r.id = p.room_id
    where p.room_id = p_room_id and p.session_hash = p_session_hash
    for share of r;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;

  if p_guessed_role is null or p_guessed_role not in ('good', 'anti')
    or p_guessed_santa_id = me or not exists (
      select from public.participants where room_id = p_room_id and id = p_guessed_santa_id
    ) then raise exception 'bad_request'; end if;

  if not exists (select from public.gifts where room_id = p_room_id and giver_id = me) then
    raise exception 'gift_required';
  end if;

  insert into public.guesses (room_id, guesser_id, guessed_santa_id, guessed_role)
    values (p_room_id, me, p_guessed_santa_id, p_guessed_role)
    on conflict (room_id, guesser_id) do nothing;
  if not found then raise exception 'already_submitted'; end if;
  return jsonb_build_object('guessSubmitted', true);
end;
$$;

revoke execute on function public.game_submit_guess(uuid, bytea, uuid, text) from public, anon, authenticated;
grant execute on function public.game_submit_guess(uuid, bytea, uuid, text) to service_role;
