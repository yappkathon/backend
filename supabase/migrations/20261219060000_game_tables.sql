-- PRD 01–14. Match String.trim() even on a database with LC_CTYPE=C.
create function public.game_trim(value text) returns text
language sql immutable strict parallel safe security invoker set search_path = ''
return btrim(value, E' \t\n\u000b\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff');

-- Explicitly reject empty arrays (array_dims returns NULL) and NULL elements.
create function public.game_valid_triple(items text[]) returns boolean
language sql immutable strict parallel safe security invoker set search_path = ''
return array_dims(items) is not distinct from '[1:3]'
  and not exists (
    select from unnest(items) as t(item)
    where item is null or public.game_trim(item) = ''
  );

revoke execute on function public.game_trim(text), public.game_valid_triple(text[])
  from public, anon, authenticated;
grant execute on function public.game_trim(text), public.game_valid_triple(text[])
  to service_role;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique check (public.game_trim(invite_code) <> ''),
  budget bigint not null check (budget between 1 and 9007199254740991),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'revealed')),
  created_at timestamptz not null default now(),
  revealed_at timestamptz,
  check ((status = 'revealed') = (revealed_at is not null))
);

create table public.participants (
  room_id uuid not null references public.rooms (id),
  id uuid not null default gen_random_uuid(),
  nickname text not null check (
    nickname <> '' and nickname = public.game_trim(nickname) and nickname is nfc normalized
  ),
  is_host boolean not null default false,
  session_hash bytea not null check (octet_length(session_hash) > 0),
  joined_at timestamptz not null default now(),
  confirmed_at timestamptz,
  primary key (room_id, id),
  unique (room_id, nickname),
  unique (room_id, session_hash)
);

create unique index participants_one_host_per_room on public.participants (room_id) where is_host;

create table public.profiles (
  room_id uuid not null,
  participant_id uuid not null,
  likes text not null check (public.game_trim(likes) <> ''),
  habits text not null check (public.game_trim(habits) <> ''),
  avoid text not null check (public.game_trim(avoid) <> ''),
  primary key (room_id, participant_id),
  foreign key (room_id, participant_id) references public.participants (room_id, id)
);

-- D2: the giver identifies one direction of a possible reciprocal match.
create table public.assignments (
  room_id uuid not null,
  giver_id uuid not null,
  receiver_id uuid not null,
  role text not null check (role in ('good', 'anti')),
  primary key (room_id, giver_id),
  unique (room_id, receiver_id),
  check (giver_id <> receiver_id),
  foreign key (room_id, giver_id) references public.participants (room_id, id),
  foreign key (room_id, receiver_id) references public.participants (room_id, id)
);

create table public.exchanges (
  room_id uuid not null,
  giver_id uuid not null,
  questions text[] not null check (public.game_valid_triple(questions)),
  answers text[] check (public.game_valid_triple(answers)),
  primary key (room_id, giver_id),
  foreign key (room_id, giver_id) references public.assignments (room_id, giver_id)
);

create table public.gifts (
  room_id uuid not null,
  giver_id uuid not null,
  name text not null check (public.game_trim(name) <> ''),
  reason text not null check (public.game_trim(reason) <> ''),
  from_candidate boolean not null,
  primary key (room_id, giver_id),
  foreign key (room_id, giver_id) references public.assignments (room_id, giver_id)
);

create table public.guesses (
  room_id uuid not null,
  guesser_id uuid not null,
  guessed_santa_id uuid not null,
  guessed_role text not null check (guessed_role in ('good', 'anti')),
  primary key (room_id, guesser_id),
  check (guesser_id <> guessed_santa_id),
  foreign key (room_id, guesser_id) references public.gifts (room_id, giver_id),
  foreign key (room_id, guessed_santa_id) references public.participants (room_id, id)
);

-- No browser policies. Remove default API privileges even on auto-exposed schemas.
alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.profiles enable row level security;
alter table public.assignments enable row level security;
alter table public.exchanges enable row level security;
alter table public.gifts enable row level security;
alter table public.guesses enable row level security;

revoke all on public.rooms, public.participants, public.profiles, public.assignments,
  public.exchanges, public.gifts, public.guesses from public, anon, authenticated, service_role;
grant select, insert on public.rooms, public.participants, public.profiles, public.assignments,
  public.exchanges, public.gifts, public.guesses to service_role;
grant update (status, revealed_at) on public.rooms to service_role;
grant update (confirmed_at) on public.participants to service_role;
grant update (likes, habits, avoid) on public.profiles to service_role;
grant update (answers) on public.exchanges to service_role;
