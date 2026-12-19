-- PRD 03 · Keep the internal fields needed for D1 but never count members on an invitation.
create or replace function public.game_invite(p_invite_code text) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'roomId', r.id, 'status', r.status, 'hostNickname', h.nickname, 'budget', r.budget
  )
  from public.rooms r
  join public.participants h on h.room_id = r.id and h.is_host
  where r.invite_code = p_invite_code
$$;

revoke execute on function public.game_invite(text) from public, anon, authenticated;
grant execute on function public.game_invite(text) to service_role;
