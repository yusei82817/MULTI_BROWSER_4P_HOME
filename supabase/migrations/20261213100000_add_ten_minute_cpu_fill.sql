-- Add persistent CPU seats and a host-independent, client-triggered 10-minute fill RPC.
create table if not exists public.room_bots (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 16),
  seat smallint not null check (seat between 1 and 5),
  created_at timestamptz not null default now(),
  unique (room_id, seat)
);

alter table public.room_bots enable row level security;
revoke all on table public.room_bots from public, anon, authenticated;
grant select on table public.room_bots to authenticated;
drop policy if exists "Room members can view room bots" on public.room_bots;
create policy "Room members can view room bots"
on public.room_bots for select to authenticated
using (
  exists (
    select 1 from public.room_members rm
    where rm.room_id = room_bots.room_id
      and rm.user_id = auth.uid()
  )
);

create or replace function private.fill_room_with_bots_impl(p_room_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_added integer := 0;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_room_id::text, 0)
  );

  select * into v_room
  from public.game_rooms
  where id = p_room_id
  for update;

  if not found or v_room.status <> 'waiting' then
    return 0;
  end if;

  if not exists (
    select 1 from public.room_members rm
    where rm.room_id = p_room_id and rm.user_id = v_user_id
  ) then
    raise exception 'ROOM_MEMBERSHIP_REQUIRED';
  end if;

  if v_room.created_at > now() - interval '10 minutes' then
    return 0;
  end if;

  insert into public.room_bots(room_id, display_name, seat)
  select p_room_id, 'CPU ' || slots.seat::text, slots.seat::smallint
  from pg_catalog.generate_series(1, v_room.max_players) as slots(seat)
  where not exists (
    select 1 from public.room_members rm
    where rm.room_id = p_room_id and rm.seat = slots.seat
  )
  and not exists (
    select 1 from public.room_bots rb
    where rb.room_id = p_room_id and rb.seat = slots.seat
  )
  order by slots.seat
  on conflict (room_id, seat) do nothing;

  get diagnostics v_added = row_count;
  return v_added;
end;
$function$;

revoke all on function private.fill_room_with_bots_impl(uuid) from public, anon, authenticated;

create or replace function public.fill_room_with_bots(p_room_id uuid)
returns integer
language sql
security definer
set search_path to ''
as $function$
  select private.fill_room_with_bots_impl(p_room_id);
$function$;

revoke all on function public.fill_room_with_bots(uuid) from public, anon;
grant execute on function public.fill_room_with_bots(uuid) to authenticated;

-- A late human can replace the highest-seat CPU while the room is still waiting.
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
    and not exists (
      select 1 from public.room_bots rb
      where rb.room_id = v_room.id and rb.seat = slots.seat
    )
    order by slots.seat
    limit 1;

    if v_seat is null then
      select rb.seat into v_seat
      from public.room_bots rb
      where rb.room_id = v_room.id
      order by rb.seat desc
      limit 1;

      if v_seat is not null then
        delete from public.room_bots rb
        where rb.room_id = v_room.id and rb.seat = v_seat;
      end if;
    end if;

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

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'room_bots'
  ) then
    alter publication supabase_realtime add table public.room_bots;
  end if;
end;
$$;
