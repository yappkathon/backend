-- PRD 13 · D5. Serialize with submissions and other reveals on the room.
create function public.game_reveal_room(p_room_id uuid, p_session_hash bytea)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  phase text;
  host boolean;
begin
  select status into phase from public.rooms where id = p_room_id for update;
  select is_host into host from public.participants
    where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if not host then raise exception 'forbidden'; end if;
  if phase <> 'playing' then raise exception 'wrong_phase'; end if;

  -- Include every participant, even if their browser has disconnected.
  if exists (
    select from public.participants p
    left join public.gifts g on g.room_id = p.room_id and g.giver_id = p.id
    left join public.guesses q on q.room_id = p.room_id and q.guesser_id = p.id
    where p.room_id = p_room_id and (g.giver_id is null or q.guesser_id is null)
  ) then raise exception 'reveal_pending'; end if;

  update public.rooms set status = 'revealed', revealed_at = clock_timestamp()
    where id = p_room_id;
  return jsonb_build_object('status', 'revealed');
end;
$$;

revoke execute on function public.game_reveal_room(uuid, bytea) from public, anon, authenticated;
grant execute on function public.game_reveal_room(uuid, bytea) to service_role;
