-- Live household updates: the app listens for changes to these tables, but they
-- were never added to Supabase's realtime publication, so nothing was sent.
-- Realtime still applies each table's row-level security to what a user receives.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['food_items', 'household_shopping_list', 'saved_recipes'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
