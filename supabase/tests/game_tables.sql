-- PRD 01–14. Run on an isolated local database as postgres after the migration.
begin;

create function pg_temp.expect_error(expected text, statement text) returns void
language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate = expected then return; end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %', expected, statement;
end;
$$;

set local role service_role;

-- PRD 01–14: check every column, including keys and immutable D4 submissions.
-- WHERE false exercises the permission check without touching any data.
do $$
declare
  col record;
  statement text;
begin
  for col in
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public' and table_name in
      ('rooms', 'participants', 'profiles', 'assignments', 'exchanges', 'gifts', 'guesses')
  loop
    statement := format('update public.%I set %I = %I where false',
                        col.table_name, col.column_name, col.column_name);
    if (col.table_name, col.column_name) in (
      ('rooms', 'status'), ('rooms', 'revealed_at'), ('participants', 'confirmed_at'),
      ('profiles', 'likes'), ('profiles', 'habits'), ('profiles', 'avoid'), ('exchanges', 'answers')
    ) then
      execute statement;
    else
      perform pg_temp.expect_error('42501', statement);
    end if;
  end loop;
end;
$$;

do $$
declare
  room uuid;
  other_room uuid;
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  bad text[];
begin
  -- 01–05: rooms, sessions and profiles
  insert into public.rooms (invite_code, budget) values ('TEST01', 1) returning id into room;
  insert into public.rooms (invite_code, budget) values ('TEST02', 9007199254740991) returning id into other_room;
  perform pg_temp.expect_error('23505', 'insert into public.rooms (invite_code, budget) values (''TEST01'', 1)');
  perform pg_temp.expect_error('23514', 'insert into public.rooms (invite_code, budget) values (''TEST03'', 0)');
  perform pg_temp.expect_error('23514', 'insert into public.rooms (invite_code, budget) values (''TEST03'', 9007199254740992)');
  perform pg_temp.expect_error('23514', 'update public.rooms set status = ''revealed''');
  perform pg_temp.expect_error('23514', 'update public.rooms set status = ''ready_to_reveal''');
  insert into public.participants (room_id, id, nickname, is_host, session_hash) values
    (room, a, '가', true, 'a'), (room, b, '나', false, 'b'),
    (room, c, '다', false, 'c'), (room, d, '라', false, 'd'),
    (other_room, outsider, '가', true, 'a');
  -- Check immutable fields on INSERT so UPDATE denial cannot mask a constraint failure.
  perform pg_temp.expect_error('23505', format(
    'insert into public.participants (room_id, nickname, session_hash) values (%L, ''가'', ''e'')', room));
  perform pg_temp.expect_error('23505', format(
    'insert into public.participants (room_id, nickname, session_hash) values (%L, ''마'', ''a'')', room));
  perform pg_temp.expect_error('23505', format(
    'insert into public.participants (room_id, nickname, session_hash, is_host) values (%L, ''마'', ''e'', true)', room));
  perform pg_temp.expect_error('23514', format(
    'insert into public.participants (room_id, nickname, session_hash) values (%L, %L, ''e'')', room, E'\u1100\u1161'));
  perform pg_temp.expect_error('23514', format(
    'insert into public.participants (room_id, nickname, session_hash) values (%L, '' 나'', ''e'')', room));
  insert into public.profiles values (room, a, '영화', '산책', '없음');
  perform pg_temp.expect_error('23503', format(
    'insert into public.profiles values (%L, %L, ''영화'', ''산책'', ''없음'')', room, outsider));
  perform pg_temp.expect_error('23514', 'update public.profiles set avoid = ''  ''');

  -- 04–06: test each violation before inserting the remaining pairs.
  perform pg_temp.expect_error('23503', format('insert into public.assignments values (%L,%L,%L,''good'')', room, a, outsider));
  perform pg_temp.expect_error('23503', format('insert into public.assignments values (%L,%L,%L,''good'')', room, outsider, a));
  perform pg_temp.expect_error('23514', format('insert into public.assignments values (%L,%L,%L,''good'')', room, a, a));
  perform pg_temp.expect_error('23514', format('insert into public.assignments values (%L,%L,%L,''bad'')', room, a, b));
  insert into public.assignments values (room, a, b, 'good');
  perform pg_temp.expect_error('23505', format('insert into public.assignments values (%L,%L,%L,''anti'')', room, a, c));
  perform pg_temp.expect_error('23505', format('insert into public.assignments values (%L,%L,%L,''anti'')', room, c, b));
  insert into public.assignments values (room, b, a, 'anti'), (room, c, d, 'good'), (room, d, c, 'good');
  update public.rooms set status = 'playing' where id = room;

  -- 07–09: reciprocal exchanges must remain independent.
  insert into public.exchanges (room_id, giver_id, questions) values
    (room, a, array[' 어때?! ', '왜?', '정말?']), (room, b, array['a', 'b', 'c']);
  perform pg_temp.expect_error('23505', 'insert into public.exchanges select * from public.exchanges');
  for bad in select v from (values
    ('{}'::text[]), ('{a,b}'), ('{a,b,c,d}'), ('{a,NULL,c}'), ('{a,"",c}'),
    (array['a', E'\t\n\u3000', 'c']), ('{{a,b,c}}'), ('[0:2]={a,b,c}')
  ) as invalid(v) loop
    perform pg_temp.expect_error('23514', format(
      'insert into public.exchanges (room_id, giver_id, questions) values (%L, %L, %L)', room, c, bad));
    perform pg_temp.expect_error('23514', format('update public.exchanges set answers = %L', bad));
  end loop;
  if (select count(*) from public.exchanges where room_id = room and answers is null) <> 2 then
    raise exception 'Unexpected initial answer state';
  end if;

  -- 10–12: gift before guess, even with no questions or answers
  perform pg_temp.expect_error('23503', format('insert into public.guesses values (%L,%L,%L,''good'')', room, a, b));
  perform pg_temp.expect_error('23503', format('insert into public.gifts values (%L,%L,''책'',''이유'',false)', other_room, a));
  insert into public.gifts values (room, a, '책', '이유', false), (room, c, '차', '이유', true);
  perform pg_temp.expect_error('23505', 'insert into public.gifts select * from public.gifts');
  perform pg_temp.expect_error('23503', format('insert into public.guesses values (%L,%L,%L,''good'')', room, a, outsider));
  perform pg_temp.expect_error('23514', format('insert into public.guesses values (%L,%L,%L,''good'')', room, a, a));
  perform pg_temp.expect_error('23514', format('insert into public.guesses values (%L,%L,%L,''bad'')', room, a, b));
  insert into public.guesses values (room, a, b, 'anti'), (room, c, a, 'good');
  perform pg_temp.expect_error('23505', 'insert into public.guesses select * from public.guesses');
  update public.exchanges set answers = array['1', '2', '3'] where room_id = room and giver_id = a;
  if not exists (select from public.exchanges where room_id = room and giver_id = b and answers is null)
    or not exists (select from public.exchanges where room_id = room and giver_id = a
      and questions[1] = ' 어때?! ' and answers[1] = '1') then
    raise exception 'Reciprocal exchanges mixed or original text changed';
  end if;

  -- 13–14: room reveal time and individual confirmations are separate.
  insert into public.gifts values (room, b, '책', '이유', false), (room, d, '차', '이유', false);
  insert into public.guesses values (room, b, a, 'good'), (room, d, a, 'anti');
  update public.rooms set status = 'revealed', revealed_at = now() where id = room;
  update public.participants set confirmed_at = now() where room_id = room and id = a;
  if (select count(confirmed_at) from public.participants where room_id = room) <> 1 then
    raise exception 'Expected one confirmation';
  end if;
end;
$$;

reset role;

do $$
declare
  browser text;
  relation regclass;
begin
  foreach browser in array array['anon', 'authenticated'] loop
    execute format('set local role %I', browser);
    foreach relation in array array['public.rooms', 'public.participants', 'public.profiles',
      'public.assignments', 'public.exchanges', 'public.gifts', 'public.guesses']::regclass[] loop
      if not row_security_active(relation) then
        raise exception 'RLS inactive on % for %', relation, browser;
      end if;
      perform pg_temp.expect_error('42501', format('select * from %s', relation));
      perform pg_temp.expect_error('42501', format('insert into %s default values', relation));
      perform pg_temp.expect_error('42501', format('update %s set %I = default', relation,
        case when relation = 'public.rooms'::regclass then 'id' else 'room_id' end));
      perform pg_temp.expect_error('42501', format('delete from %s', relation));
    end loop;
    perform pg_temp.expect_error('42501', 'select public.game_trim(''abc'')');
    perform pg_temp.expect_error('42501', 'select public.game_valid_triple(array[''a'',''b'',''c''])');
    reset role;
  end loop;
end;
$$;

rollback;
