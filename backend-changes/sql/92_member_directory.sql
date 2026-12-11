begin;
-- No existing birthday, reservation, attendance or reward records are changed.
create table if not exists public.member_profiles (
 member_id uuid primary key references public.members(id) on delete cascade,
 directory_visible boolean not null default false,
 birthday_visible boolean not null default false,
 avatar_path text,
 updated_at timestamptz not null default now(),
 constraint member_avatar_path check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$')
);
alter table public.member_profiles enable row level security;
revoke all on public.member_profiles from public,anon,authenticated;
grant select,insert,update,delete on public.member_profiles to service_role;
create table if not exists public.member_directory_limits (
 member_id uuid references public.members(id) on delete cascade,
 bucket text not null, window_start timestamptz not null default now(), hits integer not null default 0,
 primary key(member_id,bucket)
);
alter table public.member_directory_limits enable row level security;
revoke all on public.member_directory_limits from public,anon,authenticated;
grant select,insert,update,delete on public.member_directory_limits to service_role;
create or replace function public.ownpace_directory_limit(p_member_id uuid,p_bucket text,p_limit integer,p_seconds integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare allowed boolean;
begin
 insert into public.member_directory_limits(member_id,bucket,hits) values(p_member_id,p_bucket,0) on conflict do nothing;
 update public.member_directory_limits set
 hits=case when window_start < now()-make_interval(secs=>p_seconds) then 1 else hits+1 end,
 window_start=case when window_start < now()-make_interval(secs=>p_seconds) then now() else window_start end
 where member_id=p_member_id and bucket=p_bucket returning hits<=p_limit into allowed;
 return coalesce(allowed,false);
end $$;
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
 where m.id=p_target_id and exists(select 1 from public.members where id=p_viewer_id)
 and (coalesce(p.directory_visible,false) or m.id=p_viewer_id);
$$;
create or replace function public.ownpace_member_directory(p_viewer_id uuid,p_search text default '',p_offset integer default 0)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select m.id,m.nickname,(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id) as attendance_count
 from public.members m join public.member_profiles p on p.member_id=m.id
 where p.directory_visible and exists(select 1 from public.members where id=p_viewer_id)
 and (p_search='' or position(lower(left(p_search,40)) in lower(m.nickname))>0)
 order by lower(m.nickname),m.id limit 21 offset greatest(0,least(10000,p_offset))
 ) result;
$$;
create or replace function public.ownpace_event_member_rows(p_viewer_id uuid,p_event_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(row_to_json(result)),'[]'::jsonb) from (
 select case when coalesce(p.directory_visible,false) then m.id else null end as profile_id,m.nickname,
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
revoke all on function public.ownpace_directory_limit(uuid,text,integer,integer) from public,anon,authenticated;
revoke all on function public.ownpace_member_card(uuid,uuid) from public,anon,authenticated;
revoke all on function public.ownpace_member_directory(uuid,text,integer) from public,anon,authenticated;
revoke all on function public.ownpace_event_member_rows(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ownpace_directory_limit(uuid,text,integer,integer) to service_role;
grant execute on function public.ownpace_member_card(uuid,uuid) to service_role;
grant execute on function public.ownpace_member_directory(uuid,text,integer) to service_role;
grant execute on function public.ownpace_event_member_rows(uuid,uuid) to service_role;
-- Private bucket; browser roles have no new object policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('member-avatars','member-avatars',false,409600,array['image/webp']) on conflict(id) do nothing;
-- Do not silently reuse a public or incompatible bucket with the same name.
do $$ begin
 if not exists(select 1 from storage.buckets where id='member-avatars'
   and public=false and file_size_limit=409600 and allowed_mime_types=array['image/webp']) then
   raise exception 'member-avatars bucket configuration differs: stop and inspect before deployment';
 end if;
end $$;
commit;
