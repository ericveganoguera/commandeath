-- =====================================================================
-- Commandeath · esquema de base de datos para Supabase
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pega este archivo → Run.
-- Se puede ejecutar más de una vez: todo usa "if not exists" / "or replace".
--
-- Modelo:
--   profiles      un perfil por cuenta (Google o Apple), con código de amigo
--   friendships   solicitudes y amistades entre perfiles
--   play_groups   grupos de juego (vuestra mesa), con código de invitación
--   group_members quién pertenece a cada grupo
--   games         una fila por partida terminada (opcionalmente de un grupo)
--   game_players  una fila por asiento de cada partida (cuenta o invitado)
--
-- Seguridad: toda tabla tiene RLS. Escribir partidas y amistades solo se
-- hace con funciones (RPC) que validan los datos en el servidor.
-- =====================================================================

-- ---------- Códigos de amigo ----------
create or replace function public.new_friend_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sin 0/O ni 1/I
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where friend_code = code);
  end loop;
  return code;
end;
$$;

-- ---------- Tablas ----------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 24),
  color        text not null default '#2a62c9'
               check (color ~ '^#[0-9a-fA-F]{6}(/#[0-9a-fA-F]{6})?$'),
  avatar_url   text check (avatar_url is null or avatar_url ~ '^https://'),
  friend_code  text not null unique,
  created_at   timestamptz not null default now()
);

create table if not exists public.friendships (
  requester  uuid not null references public.profiles (id) on delete cascade,
  addressee  uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- una sola relación por pareja, sea quien sea quien la pidió
create unique index if not exists friendships_pair
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee on public.friendships (addressee);

create table if not exists public.play_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  invite_code text not null unique,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id  uuid not null references public.play_groups (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

create table if not exists public.games (
  id          text primary key check (char_length(id) between 6 and 40),
  created_by  uuid references public.profiles (id) on delete set null,
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  duration_ms integer not null check (duration_ms >= 0),
  start_life  integer not null check (start_life between 1 and 999),
  n_players   smallint not null check (n_players between 2 and 6),
  timer       boolean not null default false,
  rounds      integer,
  turns       integer,
  winner_seat smallint check (winner_seat between 0 and 5),
  group_id    uuid references public.play_groups (id) on delete set null,
  series      jsonb,
  log         jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists games_created_by on public.games (created_by);
create index if not exists games_group on public.games (group_id);

create table if not exists public.game_players (
  game_id        text not null references public.games (id) on delete cascade,
  seat           smallint not null check (seat between 0 and 5),
  user_id        uuid references public.profiles (id) on delete set null, -- null = invitado
  name           text not null check (char_length(name) between 1 and 40),
  color          text not null,
  partner        boolean not null default false,
  place          smallint,
  killed_by_seat smallint,
  death_at_s     integer,
  death_round    integer,
  final_life     integer,
  poison         integer not null default 0,
  kills          integer not null default 0,
  life_lost      integer not null default 0,
  life_gained    integer not null default 0,
  cmd_dealt      integer not null default 0,
  cmd_taken      integer not null default 0,
  low_life       integer,
  high_life      integer,
  turn_times     integer[] not null default '{}',
  cmd            jsonb,
  tax            jsonb,
  primary key (game_id, seat)
);
create index if not exists game_players_user on public.game_players (user_id);

-- ---------- Funciones auxiliares (security definer evita recursión en RLS) ----------
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

create or replace function public.is_member(gid uuid, u uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = u);
$$;

create or replace function public.shares_group(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.group_members x
                 join public.group_members y on y.group_id = x.group_id
                 where x.user_id = a and y.user_id = b);
$$;

create or replace function public.can_see_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target = auth.uid()
    or exists (select 1 from public.friendships f
               where (f.requester = auth.uid() and f.addressee = target)
                  or (f.addressee = auth.uid() and f.requester = target))
    or public.shares_group(auth.uid(), target)
    or exists (select 1 from public.game_players me
               join public.game_players other on other.game_id = me.game_id
               where me.user_id = auth.uid() and other.user_id = target);
$$;

create or replace function public.can_see_game(gid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.games g where g.id = gid and g.created_by = auth.uid())
      or exists (select 1 from public.game_players p where p.game_id = gid and p.user_id = auth.uid())
      or exists (select 1 from public.games g join public.group_members m on m.group_id = g.group_id
                 where g.id = gid and m.user_id = auth.uid());
$$;

-- ---------- Perfil automático al registrarse ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nm text;
  av text;
begin
  nm := coalesce(nullif(btrim(meta ->> 'full_name'), ''), nullif(btrim(meta ->> 'name'), ''),
                 split_part(coalesce(new.email, 'Jugador'), '@', 1));
  -- solo el nombre de pila, como mucho 24 caracteres
  nm := left(split_part(nm, ' ', 1), 24);
  if nm = '' then nm := 'Jugador'; end if;
  av := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
  if av is not null and av !~ '^https://' then av := null; end if;
  insert into public.profiles (id, display_name, avatar_url, friend_code)
  values (new.id, nm, av, public.new_friend_code())
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- RLS ----------
alter table public.profiles     enable row level security;
alter table public.friendships  enable row level security;
alter table public.play_groups  enable row level security;
alter table public.group_members enable row level security;
alter table public.games        enable row level security;
alter table public.game_players enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (public.can_see_profile(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));

drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));

drop policy if exists play_groups_select on public.play_groups;
create policy play_groups_select on public.play_groups
  for select to authenticated using (public.is_member(id, auth.uid()));

drop policy if exists group_members_select on public.group_members;
create policy group_members_select on public.group_members
  for select to authenticated using (public.is_member(group_id, auth.uid()));

drop policy if exists games_select on public.games;
create policy games_select on public.games
  for select to authenticated using (public.can_see_game(id));

drop policy if exists games_delete on public.games;
create policy games_delete on public.games
  for delete to authenticated using (created_by = auth.uid());

drop policy if exists game_players_select on public.game_players;
create policy game_players_select on public.game_players
  for select to authenticated using (public.can_see_game(game_id));

-- Privilegios: el cliente solo puede cambiar nombre, color y avatar de su perfil.
revoke all on public.profiles, public.friendships, public.play_groups, public.group_members, public.games, public.game_players from anon, authenticated;
grant select on public.profiles, public.friendships, public.play_groups, public.group_members, public.games, public.game_players to authenticated;
grant update (display_name, color, avatar_url) on public.profiles to authenticated;
grant delete on public.friendships, public.games to authenticated;

-- ---------- RPC: amigos ----------
create or replace function public.find_profile_by_code(code text)
returns table (id uuid, display_name text, color text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.display_name, p.color, p.avatar_url
  from public.profiles p
  where p.friend_code = upper(btrim(code)) and auth.uid() is not null;
$$;

-- Devuelve: 'sent' (solicitud enviada), 'accepted' (ya erais amigos o se aceptó la suya),
-- 'pending' (ya le habías escrito) o 'self'.
create or replace function public.send_friend_request(code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  existing public.friendships;
begin
  if me is null then raise exception 'Hay que iniciar sesión'; end if;
  select p.id into other from public.profiles p where p.friend_code = upper(btrim(code));
  if other is null then raise exception 'No existe ningún jugador con ese código'; end if;
  if other = me then return 'self'; end if;
  select * into existing from public.friendships f
    where (f.requester = me and f.addressee = other) or (f.requester = other and f.addressee = me);
  if found then
    if existing.status = 'accepted' then return 'accepted'; end if;
    if existing.addressee = me then
      update public.friendships set status = 'accepted' where requester = other and addressee = me;
      return 'accepted';
    end if;
    return 'pending';
  end if;
  insert into public.friendships (requester, addressee) values (me, other);
  return 'sent';
end;
$$;

create or replace function public.respond_friend_request(other uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Hay que iniciar sesión'; end if;
  if accept then
    update public.friendships set status = 'accepted'
      where requester = other and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships where requester = other and addressee = auth.uid();
  end if;
end;
$$;

-- ---------- RPC: guardar una partida ----------
-- Idempotente: si la partida ya existe (se reintentó la subida) no hace nada.
-- Solo se puede apuntar en una partida a uno mismo, a amigos aceptados y a gente de tus grupos.
create or replace function public.save_game(g jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pl jsonb;
  uid uuid;
  n int;
begin
  if me is null then raise exception 'Hay que iniciar sesión'; end if;
  if exists (select 1 from public.games where id = g ->> 'id') then return g ->> 'id'; end if;
  if nullif(g ->> 'groupId', '') is not null and not public.is_member((g ->> 'groupId')::uuid, me) then
    raise exception 'No perteneces a ese grupo';
  end if;
  n := jsonb_array_length(g -> 'players');
  if n < 2 or n > 6 then raise exception 'Número de jugadores no válido'; end if;

  for pl in select * from jsonb_array_elements(g -> 'players') loop
    uid := nullif(pl ->> 'userId', '')::uuid;
    if uid is not null and uid <> me and not public.are_friends(me, uid) and not public.shares_group(me, uid) then
      raise exception 'Solo puedes añadir a una partida a tus amigos o a gente de tus grupos';
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(g -> 'players') e where e ->> 'userId' is not null)
     <> (select count(distinct e ->> 'userId') from jsonb_array_elements(g -> 'players') e where e ->> 'userId' is not null) then
    raise exception 'Un jugador aparece dos veces';
  end if;

  insert into public.games (id, created_by, started_at, ended_at, duration_ms, start_life, n_players,
                            timer, rounds, turns, winner_seat, group_id, series, log)
  values (g ->> 'id', me,
          to_timestamp((g ->> 'date')::bigint / 1000.0), to_timestamp((g ->> 'end')::bigint / 1000.0),
          (g ->> 'duration')::int, (g ->> 'startLife')::int, n,
          coalesce((g ->> 'timer')::boolean, false), (g ->> 'rounds')::int, (g ->> 'turns')::int,
          (g ->> 'winner')::smallint, nullif(g ->> 'groupId', '')::uuid, g -> 'series', g -> 'log');

  insert into public.game_players (game_id, seat, user_id, name, color, partner, place, killed_by_seat,
      death_at_s, death_round, final_life, poison, kills, life_lost, life_gained, cmd_dealt, cmd_taken,
      low_life, high_life, turn_times, cmd, tax)
  select g ->> 'id', (e.ord - 1)::smallint, nullif(e.p ->> 'userId', '')::uuid,
         left(coalesce(nullif(e.p ->> 'name', ''), 'Jugador'), 40), coalesce(e.p ->> 'color', '#888888'),
         coalesce((e.p ->> 'partner')::boolean, false), (e.p ->> 'place')::smallint,
         (e.p ->> 'killedBy')::smallint, (e.p ->> 'deathAt')::int, (e.p ->> 'deathRound')::int,
         (e.p ->> 'life')::int, coalesce((e.p ->> 'poison')::int, 0), coalesce((e.p ->> 'kills')::int, 0),
         coalesce((e.p ->> 'lost')::int, 0), coalesce((e.p ->> 'gained')::int, 0),
         coalesce((e.p ->> 'cmdDealt')::int, 0), coalesce((e.p ->> 'cmdTaken')::int, 0),
         (e.p ->> 'low')::int, (e.p ->> 'high')::int,
         coalesce(array(select jsonb_array_elements_text(e.p -> 'turns')::int), '{}'),
         e.p -> 'cmd', e.p -> 'tax'
  from jsonb_array_elements(g -> 'players') with ordinality as e(p, ord);

  return g ->> 'id';
end;
$$;

-- ---------- RPC: grupos de juego ----------
create or replace function public.create_group(group_name text)
returns table (id uuid, invite_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
  code text;
begin
  if me is null then raise exception 'Hay que iniciar sesión'; end if;
  if (select count(*) from public.group_members where user_id = me) >= 20 then
    raise exception 'Has llegado al máximo de 20 grupos';
  end if;
  loop
    code := public.new_friend_code();
    exit when not exists (select 1 from public.play_groups where play_groups.invite_code = code);
  end loop;
  insert into public.play_groups (name, invite_code, created_by) values (btrim(group_name), code, me) returning play_groups.id into gid;
  insert into public.group_members (group_id, user_id, role) values (gid, me, 'owner');
  return query select gid, code;
end;
$$;

create or replace function public.join_group(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'Hay que iniciar sesión'; end if;
  select g.id into gid from public.play_groups g where g.invite_code = upper(btrim(code));
  if gid is null then raise exception 'No existe ningún grupo con ese código'; end if;
  if (select count(*) from public.group_members where group_id = gid) >= 50 then
    raise exception 'El grupo está lleno (50 personas)';
  end if;
  insert into public.group_members (group_id, user_id) values (gid, me) on conflict do nothing;
  return gid;
end;
$$;

-- Salir del grupo. Si se va el último miembro, el grupo se borra (sus partidas se conservan).
create or replace function public.leave_group(gid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Hay que iniciar sesión'; end if;
  delete from public.group_members where group_id = gid and user_id = auth.uid();
  if not exists (select 1 from public.group_members where group_id = gid) then
    delete from public.play_groups where id = gid;
  elsif not exists (select 1 from public.group_members where group_id = gid and role = 'owner') then
    update public.group_members set role = 'owner'
      where group_id = gid and user_id = (select user_id from public.group_members where group_id = gid order by joined_at limit 1);
  end if;
end;
$$;

-- ---------- RPC: borrar la cuenta ----------
-- Borra la cuenta y el perfil. En las partidas ya jugadas el asiento queda como invitado
-- (con el nombre que tenía), para no estropear las estadísticas de los demás.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Hay que iniciar sesión'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.new_friend_code(), public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.are_friends(uuid, uuid), public.is_member(uuid, uuid), public.shares_group(uuid, uuid),
  public.can_see_profile(uuid), public.can_see_game(text) from public, anon;
grant execute on function public.are_friends(uuid, uuid), public.is_member(uuid, uuid), public.shares_group(uuid, uuid),
  public.can_see_profile(uuid), public.can_see_game(text) to authenticated;
revoke execute on function public.find_profile_by_code(text), public.send_friend_request(text),
  public.respond_friend_request(uuid, boolean), public.save_game(jsonb), public.delete_my_account(),
  public.create_group(text), public.join_group(text), public.leave_group(uuid) from public, anon;
grant execute on function public.find_profile_by_code(text), public.send_friend_request(text),
  public.respond_friend_request(uuid, boolean), public.save_game(jsonb), public.delete_my_account(),
  public.create_group(text), public.join_group(text), public.leave_group(uuid) to authenticated;
