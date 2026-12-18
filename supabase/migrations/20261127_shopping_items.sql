-- Personal shopping list saved to the account (for people not in a household),
-- so it survives signing out and shows up on a new phone. Households keep using
-- household_shopping_list.
CREATE TABLE IF NOT EXISTS public.shopping_items (
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id   text        NOT NULL,
  name        text        NOT NULL,
  quantity    text,
  unit        text,
  icon        text,
  recipe_id   text,
  recipe_name text,
  checked     boolean     NOT NULL DEFAULT false,
  added_at    bigint      NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_id)
);

ALTER TABLE public.shopping_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own shopping items" ON public.shopping_items;
CREATE POLICY "Users manage their own shopping items"
  ON public.shopping_items FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
