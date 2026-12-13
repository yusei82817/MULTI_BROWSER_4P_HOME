-- Add distinct quick and private matchmaking modes.
alter table public.game_rooms
  add column if not exists match_type text not null default 'private'
  check (match_type in ('quick','private'));

create or replace function private.quick_match_impl(p_display_name text)
returns table(room_id uuid, room_code text, seat smallint, host_user_id uuid)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_room public.game_rooms%rowtype;
  v_result record;
  v_name text := left(btrim(coalesce(p_display_name, '')), 16);
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if v_name = '' then v_name := 'Player'; end if;
  perform pg_catalog.pg_advisory_xact_lock(726401938);

  select gr.* into v_room
  from public.game_rooms gr
  where gr.match_type = 'quick'
    and gr.status = 'waiting'
    and ((select count(*) from public.room_members rm where rm.room_id = gr.id)
      + (select count(*) from public.room_bots rb where rb.room_id = gr.id)) < gr.max_players
    and not exists (select 1 from public.room_members rm
      where rm.room_id = gr.id and rm.user_id = v_user_id)
  order by gr.created_at asc
  limit 1
  for update;

  if found then
    select * into v_result from private.join_room_impl(v_room.room_code, v_name);
    return query select v_result.room_id, v_result.room_code, v_result.seat, v_result.host_user_id;
    return;
  end if;

  select * into v_result from private.create_room_impl(v_name);
  update public.game_rooms set match_type = 'quick' where id = v_result.room_id;
  return query select v_result.room_id, v_result.room_code, v_result.seat, v_result.host_user_id;
end;
$function$;

create or replace function public.quick_match(p_display_name text)
returns table(room_id uuid, room_code text, seat smallint, host_user_id uuid)
language sql
security invoker
set search_path = ''
as $function$
  select * from private.quick_match_impl(p_display_name);
$function$;

revoke all on function private.quick_match_impl(text) from public, anon, authenticated;
grant execute on function private.quick_match_impl(text) to authenticated;
revoke all on function public.quick_match(text) from public, anon, authenticated;
grant execute on function public.quick_match(text) to authenticated;
