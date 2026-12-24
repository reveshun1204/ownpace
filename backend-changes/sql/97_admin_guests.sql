-- Admin-created, event-scoped guests. Run as a migration before deploying the API.
begin;

alter table public.members add column if not exists is_guest boolean not null default false;
alter table public.members alter column line_user_id drop not null;
do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.members'::regclass and conname='members_guest_identity_check') then
    alter table public.members add constraint members_guest_identity_check
      check ((is_guest and line_user_id is null) or (not is_guest and line_user_id is not null));
  end if;
end;
$migration$;

create table if not exists public.guest_reservation_batches (
  request_id uuid primary key,
  event_id uuid not null references public.events(id) on delete restrict,
  added_by uuid not null references public.members(id) on delete restrict,
  guest_count integer not null check (guest_count between 1 and 100),
  guests jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.event_guests (
  member_id uuid primary key references public.members(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete restrict,
  guest_number integer not null check (guest_number > 0),
  request_id uuid not null references public.guest_reservation_batches(request_id) on delete restrict,
  unique (event_id, guest_number)
);
alter table public.guest_reservation_batches enable row level security;
alter table public.event_guests enable row level security;
revoke all on public.guest_reservation_batches, public.event_guests from public, anon, authenticated;
grant select, insert, update on public.guest_reservation_batches, public.event_guests to service_role;

-- A guest has no LINE recipient. Filter at the outbox boundary so every existing
-- booking/update/reminder trigger keeps its normal behavior for registered people.
create or replace function public.ownpace_skip_guest_notification()
returns trigger language plpgsql set search_path='' as $function$
begin
  if exists (select 1 from public.members where id=new.member_id and is_guest) then
    return null;
  end if;
  return new;
end;
$function$;
create or replace trigger ownpace_guest_notification_guard
before insert on public.notification_outbox for each row
execute function public.ownpace_skip_guest_notification();
revoke all on function public.ownpace_skip_guest_notification() from public, anon, authenticated;

create or replace function public.ownpace_admin_add_guests(
  p_admin_id uuid, p_event_id uuid, p_count integer, p_request_id uuid
)
returns jsonb language plpgsql set search_path='' as $function$
declare
  v_event public.events%rowtype;
  v_batch public.guest_reservation_batches%rowtype;
  v_confirmed integer;
  v_next integer;
  v_member uuid;
  v_name text;
  v_guests jsonb := '[]'::jsonb;
  i integer;
begin
  if p_admin_id is null or not exists (select 1 from public.admins where member_id=p_admin_id) then
    raise exception 'Admin access required';
  end if;
  if p_event_id is null or p_request_id is null or p_count is null or p_count not between 1 and 100 then
    raise exception 'Invalid guest request';
  end if;
  -- Same lock as book_event/cancel_reservation: capacity is checked atomically.
  select * into v_event from public.events where id=p_event_id for update;
  if not found then raise exception 'Event not found'; end if;
  select * into v_batch from public.guest_reservation_batches where request_id=p_request_id;
  if found then
    if v_batch.event_id<>p_event_id or v_batch.added_by<>p_admin_id or v_batch.guest_count<>p_count then
      raise exception 'Guest request mismatch';
    end if;
    return jsonb_build_object('guests',v_batch.guests,'replayed',true);
  end if;
  if v_event.status not in ('open','closed') or v_event.ends_at<=now() then
    raise exception 'Event unavailable';
  end if;
  if exists (select 1 from public.reservations where event_id=p_event_id and status='waitlisted') then
    raise exception 'Waiting list has priority';
  end if;
  select count(*)::integer into v_confirmed from public.reservations where event_id=p_event_id and status='confirmed';
  if v_confirmed+p_count>v_event.capacity then raise exception 'Not enough spaces'; end if;
  select coalesce(max(guest_number),0)+1 into v_next from public.event_guests where event_id=p_event_id;
  insert into public.guest_reservation_batches(request_id,event_id,added_by,guest_count)
    values(p_request_id,p_event_id,p_admin_id,p_count);
  for i in 0..p_count-1 loop
    v_name := 'ゲスト'||(v_next+i)::text;
    insert into public.members(line_user_id,nickname,is_guest) values(null,v_name,true) returning id into v_member;
    insert into public.event_guests(member_id,event_id,guest_number,request_id) values(v_member,p_event_id,v_next+i,p_request_id);
    insert into public.reservations(event_id,member_id,status) values(p_event_id,v_member,'confirmed');
    v_guests := v_guests||jsonb_build_array(jsonb_build_object('member_id',v_member,'nickname',v_name));
  end loop;
  update public.guest_reservation_batches set guests=v_guests where request_id=p_request_id;
  return jsonb_build_object('guests',v_guests,'replayed',false);
end;
$function$;
revoke all on function public.ownpace_admin_add_guests(uuid,uuid,integer,uuid) from public, anon, authenticated;
grant execute on function public.ownpace_admin_add_guests(uuid,uuid,integer,uuid) to service_role;

-- Directory definitions below retain the current behavior for registered members.

CREATE OR REPLACE FUNCTION public.ownpace_member_directory(p_viewer_id uuid, p_search text DEFAULT ''::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select m.id,m.nickname,(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id) as attendance_count
 from public.members m left join public.member_profiles p on p.member_id=m.id
 where not m.is_guest and exists(select 1 from public.members where id=p_viewer_id and not is_guest)
 and (p_search='' or position(lower(left(p_search,40)) in lower(m.nickname))>0)
 order by lower(m.nickname),m.id limit 21 offset greatest(0,least(10000,p_offset))
 ) result;
$function$
;

CREATE OR REPLACE FUNCTION public.ownpace_member_card(p_viewer_id uuid, p_target_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',m.id,'nickname',m.nickname,
 'attendance_count',(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id),
 'first_attended_at',(select min(e.starts_at) from public.attendance a join public.events e on e.id=a.event_id where a.member_id=m.id),
 'shared_count',(select count(distinct a.event_id) from public.attendance a join public.attendance b on a.event_id=b.event_id where a.member_id=m.id and b.member_id=p_viewer_id),
 'birthday_month',case when coalesce(p.birthday_visible,false) then m.birthday_month else null end,
 'birthday_day',case when coalesce(p.birthday_visible,false) then m.birthday_day else null end,
 'intro',p.intro,'avatar_path',p.avatar_path)
 from public.members m left join public.member_profiles p on p.member_id=m.id
 where m.id=p_target_id and not m.is_guest and exists(select 1 from public.members where id=p_viewer_id and not is_guest);
$function$
;

CREATE OR REPLACE FUNCTION public.ownpace_event_member_rows(p_viewer_id uuid, p_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select case when m.is_guest then null else m.id end as profile_id,m.nickname,m.is_guest,
 case when m.is_guest then null else (select count(distinct a.event_id) from public.attendance a where a.member_id=m.id) end as attendance_count,
 case when m.is_guest then null else (select count(distinct a.event_id) from public.attendance a join public.events old on old.id=a.event_id
   where a.member_id=m.id and a.event_id<>e.id and old.starts_at<e.starts_at)+1 end as visit_number
 from public.reservations r join public.members m on m.id=r.member_id join public.events e on e.id=r.event_id
 left join public.member_profiles p on p.member_id=m.id
 where r.event_id=p_event_id and r.status='confirmed' and e.status in ('open','closed')
 and exists(select 1 from public.members where id=p_viewer_id and not is_guest)
 order by r.created_at,r.id limit 100
 ) result;
$function$
;

commit;
