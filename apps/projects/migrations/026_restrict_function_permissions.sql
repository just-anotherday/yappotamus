ALTER FUNCTION public.update_updated_at_column() SET search_path = pg_catalog;
DO $$
BEGIN
  -- Supabase installs this event trigger only on some databases.
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;
