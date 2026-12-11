begin;
-- Basic profiles are available to every LINE-authenticated registered member.
-- Existing birthday visibility and photos are retained; no birthday is made visible automatically.
-- Legacy directory_visible no longer controls basic-profile access.
alter table public.member_profiles alter column directory_visible set default true;
create or replace function public.ownpace_member_card(p_viewer_id uuid,p_target_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',m.id,'nickname',m.nickname,
 'attendance_count',(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id),
 'first_attended_at',(select min(e.starts_at) from public.attendance a join public.events e on e.id=a.event_id where a.member_id=m.id),
 'shared_count',(select count(distinct a.event_id) from public.attendance a join public.attendance b on a.event_id=b.event_id where a.member_id=m.id and b.member_id=p_viewer_id),
 'birthday_month',case when coalesce(p.birthday_visible,false) then m.birthday_month else null end,
 'birthday_day',case when coalesce(p.birthday_visible,false) then m.birthday_day else null end,
 'avatar_path',p.avatar_path)
 from public.members m left join public.member_profiles p on p.member_id=m.id
 where m.id=p_target_id and exists(select 1 from public.members where id=p_viewer_id);
$$;
create or replace function public.ownpace_member_directory(p_viewer_id uuid,p_search text default '',p_offset integer default 0)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select m.id,m.nickname,(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id) as attendance_count
 from public.members m left join public.member_profiles p on p.member_id=m.id
 where exists(select 1 from public.members where id=p_viewer_id)
 and (p_search='' or position(lower(left(p_search,40)) in lower(m.nickname))>0)
 order by lower(m.nickname),m.id limit 21 offset greatest(0,least(10000,p_offset))
 ) result;
$$;
create or replace function public.ownpace_event_member_rows(p_viewer_id uuid,p_event_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select m.id as profile_id,m.nickname,
 (select count(distinct a.event_id) from public.attendance a where a.member_id=m.id) as attendance_count,
 (select count(distinct a.event_id) from public.attendance a join public.events old on old.id=a.event_id
   where a.member_id=m.id and a.event_id<>e.id and old.starts_at<e.starts_at)+1 as visit_number
 from public.reservations r join public.members m on m.id=r.member_id join public.events e on e.id=r.event_id
 left join public.member_profiles p on p.member_id=m.id
 where r.event_id=p_event_id and r.status='confirmed' and e.status in ('open','closed')
 and exists(select 1 from public.members where id=p_viewer_id)
 order by r.created_at,r.id limit 100
 ) result;
$$;
revoke all on function public.ownpace_member_card(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ownpace_member_card(uuid,uuid) to service_role;
revoke all on function public.ownpace_member_directory(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.ownpace_member_directory(uuid,text,integer) to service_role;
revoke all on function public.ownpace_event_member_rows(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ownpace_event_member_rows(uuid,uuid) to service_role;
commit;
