-- Read-only aggregate for the dedicated public Edge Function.
-- Applies to the existing events/reservations tables. No table, RLS or data changes.
-- Return a bounded event list while aggregating ALL confirmed reservation rows in SQL.
begin;
create or replace function public.ownpace_public_events()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with candidates as (
    select e.id, e.title, e.venue, e.starts_at, e.ends_at,
           e.capacity, e.fee, e.status
      from public.events as e
     where e.status::text in ('open', 'closed')
       and e.ends_at > pg_catalog.now()
     order by e.starts_at asc, e.id asc
     limit 201
  ), selected as (
    select * from candidates order by starts_at asc, id asc limit 200
  ), totals as (
    select r.event_id, pg_catalog.count(*) as confirmed_count
      from public.reservations as r
      join selected as e on e.id = r.event_id
     where r.status::text = 'confirmed'
     group by r.event_id
  ), safe_rows as (
    select e.id, e.starts_at,
      pg_catalog.jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'venue', e.venue,
        'starts_at', e.starts_at,
        'ends_at', e.ends_at,
        'capacity', e.capacity,
        'fee', e.fee,
        'status', e.status::text,
        'confirmed_count', coalesce(t.confirmed_count, 0),
        'remaining', greatest(0::bigint, e.capacity::bigint - coalesce(t.confirmed_count, 0))
      ) as item
      from selected as e
      left join totals as t on t.event_id = e.id
  )
  select pg_catalog.jsonb_build_object(
    'events', coalesce((select pg_catalog.jsonb_agg(item order by starts_at asc, id asc) from safe_rows), '[]'::jsonb),
    'has_more', (select pg_catalog.count(*) > 200 from candidates)
  );
$function$;

-- Only this server-side role may invoke the aggregate. Anonymous callers use the
-- separately deployed public Edge Function, never direct table/RPC access.
revoke all on function public.ownpace_public_events() from public;
revoke all on function public.ownpace_public_events() from anon;
revoke all on function public.ownpace_public_events() from authenticated;
grant execute on function public.ownpace_public_events() to service_role;
comment on function public.ownpace_public_events() is
  'Public event fields and exact confirmed counts only; invoke via ownpace-public-events Edge Function.';
commit;
