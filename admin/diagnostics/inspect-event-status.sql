-- 読み取り専用。開催・予約・会員のデータは変更しません。
-- SupabaseのSQL Editorで実行し、結果を確認してください。
SELECT jsonb_pretty(jsonb_build_object(
  'functions', (
    SELECT jsonb_agg(jsonb_build_object(
      'name', p.proname,
      'arguments', pg_get_function_identity_arguments(p.oid),
      'definition', pg_get_functiondef(p.oid)
    ) ORDER BY p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
      AND (p.proname IN ('admin_set_event_status','cancel_reservation','guard_attended_reservation')
        OR p.oid IN (
          SELECT t.tgfoid FROM pg_trigger t
          JOIN pg_class c ON c.oid=t.tgrelid
          JOIN pg_namespace ns ON ns.oid=c.relnamespace
          WHERE ns.nspname='public' AND c.relname IN ('events','reservations','attendance') AND NOT t.tgisinternal
        ))
  ),
  'triggers', (
    SELECT jsonb_agg(jsonb_build_object('table',c.relname,'name',t.tgname,'definition',pg_get_triggerdef(t.oid)) ORDER BY c.relname,t.tgname)
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('events','reservations','attendance') AND NOT t.tgisinternal
  ),
  'constraints', (
    SELECT jsonb_agg(jsonb_build_object('table',c.relname,'name',co.conname,'definition',pg_get_constraintdef(co.oid)) ORDER BY c.relname,co.conname)
    FROM pg_constraint co JOIN pg_class c ON c.oid=co.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('events','reservations','attendance')
  )
)) AS event_status_diagnostics;
