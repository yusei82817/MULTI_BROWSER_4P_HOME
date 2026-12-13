create extension if not exists pg_cron;

create or replace function private.fill_stale_rooms_with_bots()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_room public.game_rooms%rowtype;
  v_added integer;
  v_total integer := 0;
begin
  for v_room in
    select *
    from public.game_rooms
    where status = 'waiting'
      and created_at <= now() - interval '10 minutes'
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(v_room.id::text, 0)
    );

    insert into public.room_bots(room_id, display_name, seat)
    select v_room.id, 'CPU ' || slots.seat::text, slots.seat::smallint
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
    on conflict (room_id, seat) do nothing;

    get diagnostics v_added = row_count;
    v_total := v_total + v_added;
  end loop;

  return v_total;
end;
$function$;

revoke all on function private.fill_stale_rooms_with_bots() from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'mb4ph-fill-cpu-rooms'
  limit 1;

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'mb4ph-fill-cpu-rooms',
    '* * * * *',
    'select private.fill_stale_rooms_with_bots();'
  );
end;
$$;
