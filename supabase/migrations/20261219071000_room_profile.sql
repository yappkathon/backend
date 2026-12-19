-- PRD 04·13. One snapshot for membership, roster and counts. The host is first.
create function public.game_get_room(p_room_id uuid, p_session_hash bytea)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'roomId', r.id,
    'status', case when r.status = 'playing' and n.gifts = n.total and n.guesses = n.total
                   then 'ready_to_reveal' else r.status end,
    'budget', r.budget,
    'me', jsonb_build_object('id', me.id, 'isHost', me.is_host),
    'counts', jsonb_build_object(
      'participants', n.total, 'profiles', n.profiles, 'gifts', n.gifts, 'guesses', n.guesses
    ),
    'participants', n.roster
  ) || case when me.is_host then jsonb_build_object('inviteCode', r.invite_code) else '{}'::jsonb end
  into result
  from public.rooms r
  join public.participants me on me.room_id = r.id and me.session_hash = p_session_hash
  cross join lateral (
    select count(*) as total, count(f.participant_id) as profiles, count(g.giver_id) as gifts,
      (select count(*) from public.guesses q where q.room_id = r.id) as guesses,
      jsonb_agg(jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'profileComplete', f.participant_id is not null,
        'giftRegistered', g.giver_id is not null
      ) order by p.is_host desc, p.joined_at, p.id) as roster
    from public.participants p
    left join public.profiles f on f.room_id = p.room_id and f.participant_id = p.id
    left join public.gifts g on g.room_id = p.room_id and g.giver_id = p.id
    where p.room_id = r.id
  ) n
  where r.id = p_room_id;

  if not found then raise exception 'session_required'; end if;
  return result;
end;
$$;

-- PRD 05. Serialize with joins and draw before checking the current session and phase.
create function public.game_save_profile(
  p_room_id uuid, p_session_hash bytea, p_likes text, p_habits text, p_avoid text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  phase text;
  participant uuid;
begin
  select status into phase from public.rooms where id = p_room_id for update;
  select id into participant from public.participants
    where room_id = p_room_id and session_hash = p_session_hash;
  if not found then raise exception 'session_required'; end if;
  if phase <> 'waiting' then raise exception 'wrong_phase'; end if;

  if exists (
    select from unnest(array[p_likes, p_habits, p_avoid]) as t(value)
    where value is null or length(public.game_trim(value)) not between 1 and 200
  ) then raise exception 'bad_request'; end if;

  insert into public.profiles (room_id, participant_id, likes, habits, avoid)
    values (p_room_id, participant, public.game_trim(p_likes), public.game_trim(p_habits), public.game_trim(p_avoid))
  on conflict (room_id, participant_id) do update
    set likes = excluded.likes, habits = excluded.habits, avoid = excluded.avoid;
  return jsonb_build_object('profileComplete', true);
end;
$$;

revoke execute on function public.game_get_room(uuid, bytea), public.game_save_profile(uuid, bytea, text, text, text)
  from public, anon, authenticated;
grant execute on function public.game_get_room(uuid, bytea), public.game_save_profile(uuid, bytea, text, text, text)
  to service_role;
