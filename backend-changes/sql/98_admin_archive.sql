-- Ended events are archived by the existing ends_at filters, without changing status.
-- Only empty attendance/payment history may be permanently removed by an admin.
begin;
grant delete on public.guest_reservation_batches, public.event_guests to service_role;

create or replace function public.ownpace_admin_delete_event(
  p_admin_id uuid, p_event_id uuid, p_execute boolean default false, p_confirmation text default null
)
returns jsonb language plpgsql set search_path='' as $function$
declare
  v_event public.events%rowtype;
  v_attendance integer;
  v_rewards integer;
  v_reservations integer;
  v_notifications integer;
  v_guest_ids uuid[];
  v_allowed boolean;
  v_preview jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.admins where member_id=p_admin_id) then
    raise exception 'Admin access required';
  end if;
  if p_event_id is null or p_execute is null then raise exception 'Invalid request'; end if;
  if p_execute and p_confirmation is distinct from '完全に削除' then raise exception 'Deletion confirmation required'; end if;
  -- The attendance and booking functions take this same event lock.
  select * into v_event from public.events where id=p_event_id for update;
  if not found then
    if p_execute then return jsonb_build_object('deleted',true,'already_deleted',true); end if;
    raise exception 'Event not found';
  end if;
  if v_event.ends_at>now() then raise exception 'Event not archived'; end if;
  select count(*)::integer into v_attendance from public.attendance where event_id=p_event_id;
  select count(*)::integer into v_rewards from public.reward_redemptions where event_id=p_event_id;
  select count(*)::integer into v_reservations from public.reservations where event_id=p_event_id;
  select count(*)::integer into v_notifications from public.notification_outbox where event_id=p_event_id;
  select coalesce(array_agg(member_id),'{}'::uuid[]) into v_guest_ids from public.event_guests where event_id=p_event_id;
  v_allowed := v_attendance=0 and v_rewards=0
    and not exists(select 1 from public.attendance where member_id=any(v_guest_ids))
    and not exists(select 1 from public.reward_redemptions where member_id=any(v_guest_ids));
  v_preview := jsonb_build_object('event_id',v_event.id,'venue',v_event.venue,'starts_at',v_event.starts_at,
    'ends_at',v_event.ends_at,'can_delete',v_allowed,'attendance_count',v_attendance,
    'reward_count',v_rewards,'reservation_count',v_reservations,'notification_count',v_notifications,
    'guest_count',cardinality(v_guest_ids));
  if not p_execute then return v_preview; end if;
  if not v_allowed then raise exception 'Attendance or reward records prevent deletion'; end if;
  delete from public.notification_outbox where event_id=p_event_id;
  delete from public.reservations where event_id=p_event_id;
  delete from public.event_guests where event_id=p_event_id;
  delete from public.guest_reservation_batches where event_id=p_event_id;
  -- Registered members and their profiles are never removed with a test event.
  delete from public.members where id=any(v_guest_ids) and is_guest;
  delete from public.events where id=p_event_id;
  return v_preview||jsonb_build_object('deleted',true);
end;
$function$;
revoke all on function public.ownpace_admin_delete_event(uuid,uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.ownpace_admin_delete_event(uuid,uuid,boolean,text) to service_role;
commit;
