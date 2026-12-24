-- Explicitly confirmed test-event cleanup. No event data is changed by this migration.
begin;

-- These RPCs run behind the verified LINE/admin API. Keep table DELETE rights
-- unchanged; the function owner performs only the checked, event-scoped work.
alter function public.ownpace_admin_add_guests(uuid,uuid,integer,uuid) security definer;
revoke all on function public.ownpace_admin_add_guests(uuid,uuid,integer,uuid) from public, anon, authenticated;
grant execute on function public.ownpace_admin_add_guests(uuid,uuid,integer,uuid) to service_role;

create or replace function public.ownpace_admin_delete_event(
  p_admin_id uuid, p_event_id uuid, p_execute boolean default false, p_confirmation text default null
)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare
  v_event public.events%rowtype;
  v_attendance integer;
  v_paid integer;
  v_paid_amount bigint;
  v_rewards integer;
  v_reservations integer;
  v_notifications integer;
  v_guest_ids uuid[];
  v_affected_ids uuid[];
  v_member uuid;
  v_count integer;
  v_rank smallint;
  v_history boolean;
  v_preview jsonb;
begin
  if p_admin_id is null or not exists(select 1 from public.admins where member_id=p_admin_id) then
    raise exception 'Admin access required';
  end if;
  if p_event_id is null or p_execute is null then raise exception 'Invalid request'; end if;
  if p_execute and (p_confirmation is null or p_confirmation not in ('完全に削除','テスト開催と記録を完全に削除')) then
    raise exception 'Deletion confirmation required';
  end if;
  select * into v_event from public.events where id=p_event_id for update;
  if not found then
    if p_execute then return jsonb_build_object('deleted',true,'already_deleted',true); end if;
    raise exception 'Event not found';
  end if;
  if v_event.ends_at>now() then raise exception 'Event not archived'; end if;
  select count(*)::integer,count(*) filter(where payment_status='paid')::integer,
    coalesce(sum(paid_amount),0)::bigint
    into v_attendance,v_paid,v_paid_amount from public.attendance where event_id=p_event_id;
  select count(*)::integer into v_rewards from public.reward_redemptions where event_id=p_event_id;
  select count(*)::integer into v_reservations from public.reservations where event_id=p_event_id;
  select count(*)::integer into v_notifications from public.notification_outbox where event_id=p_event_id;
  select coalesce(array_agg(member_id),'{}'::uuid[]) into v_guest_ids from public.event_guests where event_id=p_event_id;
  v_history := v_attendance>0 or v_rewards>0;
  v_preview := jsonb_build_object('event_id',v_event.id,'venue',v_event.venue,'starts_at',v_event.starts_at,
    'ends_at',v_event.ends_at,'can_delete',true,'supports_history_deletion',true,
    'requires_history_confirmation',v_history,'attendance_count',v_attendance,
    'payment_count',v_paid,'paid_amount',v_paid_amount,'reward_count',v_rewards,
    'reservation_count',v_reservations,'notification_count',v_notifications,'guest_count',cardinality(v_guest_ids));
  if not p_execute then return v_preview; end if;
  -- Old clients can still delete empty events, but cannot silently purge history.
  if v_history and p_confirmation is distinct from 'テスト開催と記録を完全に削除' then
    raise exception 'History deletion confirmation required';
  end if;

  select coalesce(array_agg(distinct m.id),'{}'::uuid[]) into v_affected_ids from (
    select member_id from public.attendance where event_id=p_event_id
    union select member_id from public.reward_redemptions where event_id=p_event_id
    union select unnest(v_guest_ids)
  ) affected join public.members m on m.id=affected.member_id;
  -- Match attendance/reward writers' event -> member lock order.
  perform m.id from public.members m where m.id=any(v_affected_ids) order by m.id for update;
  -- Restore the event's reward usage before the attendance guard runs.
  delete from public.reward_redemptions where event_id=p_event_id;
  delete from public.attendance where event_id=p_event_id;
  delete from public.notification_outbox where event_id=p_event_id;
  delete from public.reservations where event_id=p_event_id;
  delete from public.event_guests where event_id=p_event_id;
  delete from public.guest_reservation_batches where event_id=p_event_id;

  foreach v_member in array v_affected_ids loop
    select count(*)::integer into v_count from public.attendance where member_id=v_member;
    -- Remove unearned, unused grants created by test attendance. A grant referenced
    -- by another event's history is retained; normal rank checks prevent reuse.
    delete from public.member_rewards r where r.member_id=v_member
      and v_count < case r.reward_type when 'birthday' then 5 when 'allstar' then 10
        when 'legend' then 25 when 'goat' then 50 else 0 end
      and not exists(select 1 from public.reward_redemptions used where used.reward_id=r.id);
    perform public.sync_member_rewards(v_member);
    v_rank := case when v_count>=50 then 4 when v_count>=25 then 3 when v_count>=10 then 2 when v_count>=5 then 1 else 0 end;
    update public.member_rank_playback set last_rank=least(last_rank,v_rank),highest_rank=least(highest_rank,v_rank)
      where member_id=v_member;
  end loop;
  -- Retain a guest if a different event still references it. Registered members
  -- and their profiles are never deleted by this operation.
  delete from public.members m where m.id=any(v_guest_ids) and m.is_guest
    and not exists(select 1 from public.reservations r where r.member_id=m.id)
    and not exists(select 1 from public.attendance a where a.member_id=m.id)
    and not exists(select 1 from public.member_rewards r where r.member_id=m.id)
    and not exists(select 1 from public.reward_redemptions r where r.member_id=m.id or r.redeemed_by=m.id or r.reversed_by=m.id)
    and not exists(select 1 from public.notification_outbox n where n.member_id=m.id)
    and not exists(select 1 from public.admins a where a.member_id=m.id)
    and not exists(select 1 from public.guest_reservation_batches b where b.added_by=m.id);
  delete from public.events where id=p_event_id;
  return v_preview||jsonb_build_object('deleted',true);
end;
$function$;
revoke all on function public.ownpace_admin_delete_event(uuid,uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.ownpace_admin_delete_event(uuid,uuid,boolean,text) to service_role;
commit;
