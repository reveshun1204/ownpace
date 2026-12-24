-- Quota usage is an append-only monthly ledger, not an outbox-owned child.
-- Removing a test event must neither block on this history nor restore send quota.
begin;
alter table public.notification_quota_usage
  drop constraint if exists notification_quota_usage_notification_id_fkey;
comment on column public.notification_quota_usage.notification_id is
  'Historical notification UUID. Retained after outbox cleanup so monthly quota usage and retry deduplication are never reduced. Intentionally has no outbox foreign key.';
-- Keep the existing NOT NULL columns, monthly primary key, RLS, grants,
-- reserve_notification_quota checks, and every ledger/baseline row unchanged.
commit;
