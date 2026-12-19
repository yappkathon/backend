-- PRD 05–09, 12. A single snapshot, even when a draw or an answer is in flight.
create function public.game_room_me(p_room_id uuid, p_session_hash bytea)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'profile', case when mine.participant_id is not null then jsonb_build_object(
      'likes', mine.likes, 'habits', mine.habits, 'avoid', mine.avoid
    ) end,
    'outgoing', case when outgoing.giver_id is not null then jsonb_build_object(
      'role', outgoing.role,
      'receiver', jsonb_build_object(
        'nickname', receiver.nickname,
        'profile', jsonb_build_object(
          'likes', target.likes, 'habits', target.habits, 'avoid', target.avoid
        )
      ),
      'questions', sent.questions,
      'answers', sent.answers
    ) end,
    -- D2: even when both relationships are reciprocal, never identify the sender.
    'incoming', case when incoming.receiver_id is not null then jsonb_build_object(
      'questions', received.questions, 'answered', received.answers is not null
    ) end,
    'giftRegistered', gift.giver_id is not null,
    'guessSubmitted', guess.guesser_id is not null
  ) into result
  from public.participants me
  left join public.profiles mine on mine.room_id = me.room_id and mine.participant_id = me.id
  left join public.assignments outgoing on outgoing.room_id = me.room_id and outgoing.giver_id = me.id
  left join public.participants receiver on receiver.room_id = me.room_id and receiver.id = outgoing.receiver_id
  left join public.profiles target on target.room_id = me.room_id and target.participant_id = receiver.id
  left join public.exchanges sent on sent.room_id = me.room_id and sent.giver_id = me.id
  left join public.assignments incoming on incoming.room_id = me.room_id and incoming.receiver_id = me.id
  left join public.exchanges received on received.room_id = me.room_id and received.giver_id = incoming.giver_id
  left join public.gifts gift on gift.room_id = me.room_id and gift.giver_id = me.id
  left join public.guesses guess on guess.room_id = me.room_id and guess.guesser_id = me.id
  where me.room_id = p_room_id and me.session_hash = p_session_hash;

  if not found then raise exception 'session_required'; end if;
  return result;
end;
$$;

revoke execute on function public.game_room_me(uuid, bytea) from public, anon, authenticated;
grant execute on function public.game_room_me(uuid, bytea) to service_role;
