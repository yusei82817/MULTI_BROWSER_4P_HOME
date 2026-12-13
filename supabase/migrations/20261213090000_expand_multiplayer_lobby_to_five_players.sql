-- Expand the multiplayer lobby from four seats to five.
alter table public.game_rooms
  alter column max_players set default 5;

alter table public.game_rooms
  drop constraint if exists game_rooms_max_players_check;
alter table public.game_rooms
  add constraint game_rooms_max_players_check check (max_players = 5);

update public.game_rooms set max_players = 5;

alter table public.room_members
  drop constraint if exists room_members_role_check;
alter table public.room_members
  add constraint room_members_role_check
  check (role = any (array['manager','psychic','miko','curse_user','oni']::text[]));

alter table public.room_members
  drop constraint if exists room_members_seat_check;
alter table public.room_members
  add constraint room_members_seat_check check (seat >= 1 and seat <= 5);

alter table public.room_presence
  drop constraint if exists room_presence_seat_check;
alter table public.room_presence
  add constraint room_presence_seat_check check (seat >= 1 and seat <= 5);

create or replace function private.join_room_impl(p_room_code text, p_display_name text)
returns table(room_id uuid, room_code text, seat smallint, host_user_id uuid)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_seat smallint;
  v_name text := left(btrim(coalesce(p_display_name, '')), 16);
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if v_name = '' then
    v_name := 'Player';
  end if;

  select * into v_room
  from public.game_rooms
  where room_code = upper(btrim(coalesce(p_room_code, '')))
    and status = 'waiting';

  if not found then
    raise exception 'ROOM_NOT_FOUND_OR_CLOSED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_room.id::text, 0)
  );

  select * into v_room
  from public.game_rooms
  where id = v_room.id and status = 'waiting';

  if not found then
    raise exception 'ROOM_NOT_FOUND_OR_CLOSED';
  end if;

  select rm.seat into v_seat
  from public.room_members rm
  where rm.room_id = v_room.id and rm.user_id = v_user_id;

  if v_seat is null then
    select slots.seat::smallint into v_seat
    from pg_catalog.generate_series(1, v_room.max_players) as slots(seat)
    where not exists (
      select 1 from public.room_members rm
      where rm.room_id = v_room.id and rm.seat = slots.seat
    )
    order by slots.seat
    limit 1;

    if v_seat is null then
      raise exception 'ROOM_FULL';
    end if;

    insert into public.room_members(room_id, user_id, role, seat)
    values (v_room.id, v_user_id, null, v_seat);
  end if;

  insert into public.room_presence(room_id, user_id, display_name, seat)
  values (v_room.id, v_user_id, v_name, v_seat)
  on conflict (room_id, user_id)
  do update set display_name = excluded.display_name;

  return query select v_room.id, v_room.room_code, v_seat, v_room.host_user_id;
end;
$function$;
