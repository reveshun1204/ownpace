-- New playback bookkeeping only. Does not modify members, attendance or rewards.
begin;
create table if not exists public.member_rank_playback (
  member_id uuid primary key references public.members(id) on delete cascade,
  last_rank smallint not null default -1 check (last_rank between -1 and 4),
  highest_rank smallint not null default -1 check (highest_rank between -1 and 4),
  seen_at timestamptz not null default now()
);
alter table public.member_rank_playback enable row level security;
revoke all on table public.member_rank_playback from public, anon, authenticated;
grant select, insert, update on table public.member_rank_playback to service_role;
create or replace function public.ownpace_claim_rank_playback(p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $body$
declare
  previous smallint; highest smallint; current_rank smallint;
  attendance_count integer; celebrate boolean;
begin
  -- Insert + row lock serializes first access/claims from all devices.
  insert into public.member_rank_playback(member_id) values(p_member_id)
    on conflict (member_id) do nothing;
  select last_rank, highest_rank into previous, highest
    from public.member_rank_playback where member_id=p_member_id for update;
  select count(*)::integer into attendance_count
    from public.attendance where member_id=p_member_id;
  current_rank := case when attendance_count>=50 then 4 when attendance_count>=25 then 3
    when attendance_count>=10 then 2 when attendance_count>=5 then 1 else 0 end;
  -- First visit establishes a baseline. Never replay historical ranks, downgrades,
  -- or ranks already acknowledged before an attendance reversal.
  celebrate := previous>=0 and current_rank>previous and current_rank>highest;
  update public.member_rank_playback
    set last_rank=current_rank,highest_rank=greatest(highest,current_rank),seen_at=now()
    where member_id=p_member_id;
  return jsonb_build_object('success',true,'celebrate',celebrate,
    'from_rank',greatest(0,previous),'to_rank',current_rank,'attendance_count',attendance_count);
end;
$body$;
revoke all on function public.ownpace_claim_rank_playback(uuid) from public, anon, authenticated;
grant execute on function public.ownpace_claim_rank_playback(uuid) to service_role;
commit;
