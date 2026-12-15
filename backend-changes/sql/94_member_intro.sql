begin;
alter table public.member_profiles add column if not exists intro text check (char_length(intro)<=140);
create or replace function public.ownpace_member_card(p_viewer_id uuid,p_target_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',m.id,'nickname',m.nickname,
 'attendance_count',(select count(distinct a.event_id) from public.attendance a where a.member_id=m.id),
 'first_attended_at',(select min(e.starts_at) from public.attendance a join public.events e on e.id=a.event_id where a.member_id=m.id),
 'shared_count',(select count(distinct a.event_id) from public.attendance a join public.attendance b on a.event_id=b.event_id where a.member_id=m.id and b.member_id=p_viewer_id),
 'birthday_month',case when coalesce(p.birthday_visible,false) then m.birthday_month else null end,
 'birthday_day',case when coalesce(p.birthday_visible,false) then m.birthday_day else null end,
 'intro',p.intro,'avatar_path',p.avatar_path)
 from public.members m left join public.member_profiles p on p.member_id=m.id
 where m.id=p_target_id and exists(select 1 from public.members where id=p_viewer_id);
$$;
revoke all on function public.ownpace_member_card(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ownpace_member_card(uuid,uuid) to service_role;
commit;
