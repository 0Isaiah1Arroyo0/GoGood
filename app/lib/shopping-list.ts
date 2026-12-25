import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { toBuyable } from './shopping-helpers';

export const SHOPPING_LIST_KEY = 'gogood_shopping_list';

export interface ShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  unit?: string;
  icon?: string;
  recipeId?: string;
  recipeName?: string;
  checked: boolean;
  addedAt: number;
}

// ─── Local (AsyncStorage) ─────────────────────────────────────────────────────

export async function loadShoppingList(): Promise<ShoppingItem[]> {
  const raw = await AsyncStorage.getItem(SHOPPING_LIST_KEY);
  return raw ? (JSON.parse(raw) as ShoppingItem[]).map(toBuyable) : [];
}

export async function persistShoppingList(items: ShoppingItem[]): Promise<void> {
  await AsyncStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(items));
  savePersonalListToAccount(items).catch(() => {});
}

// ─── Personal list saved to the account ───────────────────────────────────────
// The list above lives on the phone; this keeps a copy on the account so it
// survives signing out. Cleared-on-sign-out flag: see USER_STORAGE_KEYS.

export const SHOPPING_RESTORED_KEY = 'gogood_shopping_restored';

async function currentUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}

async function savePersonalListToAccount(items: ShoppingItem[]): Promise<void> {
  const uid = await currentUserId();
  if (!uid) return;
  if (items.length > 0) {
    await supabase.from('shopping_items').upsert(items.map(i => ({
      user_id: uid,
      client_id: i.id,
      name: i.name,
      quantity: i.quantity ?? null,
      unit: i.unit ?? null,
      icon: i.icon ?? null,
      recipe_id: i.recipeId ?? null,
      recipe_name: i.recipeName ?? null,
      checked: i.checked,
      added_at: i.addedAt,
      updated_at: new Date().toISOString(),
    })), { onConflict: 'user_id,client_id' });
  }
  // Remove deleted items, but only once this phone has the account's list;
  // before that, an empty list here would wipe what's saved.
  if ((await AsyncStorage.getItem(SHOPPING_RESTORED_KEY)) !== uid) return;
  const { data: remote } = await supabase.from('shopping_items').select('client_id').eq('user_id', uid);
  const keep = new Set(items.map(i => i.id));
  const gone = (remote ?? []).map((r: any) => r.client_id).filter((id: string) => !keep.has(id));
  if (gone.length > 0) await supabase.from('shopping_items').delete().eq('user_id', uid).in('client_id', gone);
}

/** After signing in, bring back the shopping list saved to the account (once per sign-in). */
export async function restorePersonalShoppingList(): Promise<void> {
  const uid = await currentUserId();
  if (!uid) return;
  if ((await AsyncStorage.getItem(SHOPPING_RESTORED_KEY)) === uid) return;
  const { data, error } = await supabase.from('shopping_items').select('*').eq('user_id', uid);
  if (error || !data) return;
  const local = await loadShoppingList();
  const have = new Set(local.map(i => i.id));
  const fromAccount: ShoppingItem[] = data
    .filter((r: any) => !have.has(r.client_id))
    .map((r: any) => ({
      id: r.client_id,
      name: r.name,
      quantity: r.quantity ?? undefined,
      unit: r.unit ?? undefined,
      icon: r.icon ?? undefined,
      recipeId: r.recipe_id ?? undefined,
      recipeName: r.recipe_name ?? undefined,
      checked: !!r.checked,
      addedAt: Number(r.added_at) || Date.now(),
    }));
  const merged = [...local, ...fromAccount].sort((a, b) => a.addedAt - b.addedAt);
  await AsyncStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(merged));
  await AsyncStorage.setItem(SHOPPING_RESTORED_KEY, uid);
  if (local.length > 0) savePersonalListToAccount(merged).catch(() => {});
}

/** Which of these are already on the list (not yet checked off), so callers can
 *  say "2 added, 5 already on your list" instead of a wrong count. */
export async function alreadyOnList(
  householdId: string | null,
  items: { name: string; quantity?: string; unit?: string }[],
): Promise<Set<string>> {
  const existing = householdId
    ? await loadHouseholdShoppingList(householdId).catch(() => loadShoppingList())
    : await loadShoppingList();
  const open = new Set(existing.filter(e => !e.checked).map(e => e.name.toLowerCase()));
  return new Set(items.map(i => toBuyable(i).name.toLowerCase()).filter(n => open.has(n)));
}

/** "2 added to your list. 5 were already on it." */
export function addedMessage(total: number, dupes: number): { title: string; body: string } {
  const added = total - dupes;
  const s = (n: number) => (n === 1 ? '' : 's');
  if (added === 0) return { title: 'Already on your list', body: `All ${total} ingredient${s(total)} are already on your shopping list.` };
  return {
    title: 'Added to shopping list',
    body: `${added} ingredient${s(added)} added.` + (dupes ? ` ${dupes} ${dupes === 1 ? 'was' : 'were'} already on your list.` : ''),
  };
}

// Changes to the list on this phone run one after another, so adding or checking off
// several things quickly can't save over each other.
let lastChange: Promise<unknown> = Promise.resolve();
function inOrder<T>(change: () => Promise<T>): Promise<T> {
  const run = lastChange.then(change, change);
  lastChange = run.catch(() => {});
  return run;
}

export async function addToShoppingList(
  newItems: Omit<ShoppingItem, 'id' | 'addedAt' | 'checked'>[],
): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    newItems = newItems.map(toBuyable);
    const existing = await loadShoppingList();
    const now = Date.now();
    const merged = [...existing];
    for (let i = 0; i < newItems.length; i++) {
      const item = newItems[i];
      const alreadyExists = merged.some(
        e => e.name.toLowerCase() === item.name.toLowerCase() && !e.checked,
      );
      if (!alreadyExists) {
        merged.push({ ...item, id: `${now}-${i}`, addedAt: now, checked: false });
      }
    }
    await persistShoppingList(merged);
    return merged;
  });
}

export async function toggleShoppingItem(id: string): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    const items = await loadShoppingList();
    const updated = items.map(i => (i.id === id ? { ...i, checked: !i.checked } : i));
    await persistShoppingList(updated);
    return updated;
  });
}

export async function updateShoppingItem(
  id: string,
  updates: { name?: string; quantity?: string; unit?: string },
): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    const items = await loadShoppingList();
    const updated = items.map(i => (i.id === id ? { ...i, ...updates } : i));
    await persistShoppingList(updated);
    return updated;
  });
}

export async function removeCheckedItems(): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    const items = await loadShoppingList();
    const updated = items.filter(i => !i.checked);
    await persistShoppingList(updated);
    return updated;
  });
}

export async function removeShoppingItem(id: string): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    const items = await loadShoppingList();
    const updated = items.filter(i => i.id !== id);
    await persistShoppingList(updated);
    return updated;
  });
}

export async function removeShoppingItems(ids: string[]): Promise<ShoppingItem[]> {
  return inOrder(async () => {
    const updated = (await loadShoppingList()).filter(i => !ids.includes(i.id));
    await persistShoppingList(updated);
    return updated;
  });
}

// ─── Household (Supabase) ─────────────────────────────────────────────────────

function rowToItem(row: Record<string, any>): ShoppingItem {
  return toBuyable({
    id: row.id,
    name: row.name,
    quantity: row.quantity ?? undefined,
    unit: row.unit ?? undefined,
    icon: row.icon ?? undefined,
    recipeId: row.recipe_id ?? undefined,
    recipeName: row.recipe_name ?? undefined,
    checked: row.checked,
    addedAt: new Date(row.added_at).getTime(),
  });
}

export async function loadHouseholdShoppingList(householdId: string): Promise<ShoppingItem[]> {
  const { data, error } = await supabase
    .from('household_shopping_list')
    .select('*')
    .eq('household_id', householdId)
    .order('added_at', { ascending: true });
  // Without this, no internet looked the same as an empty list
  if (error) throw new Error(error.message);
  const list = (data ?? []).map(rowToItem);

  // Finish taking off anything that was put away when the connection dropped
  const waiting = await loadPutAwayIds();
  if (waiting.length === 0) return list;
  const left = list.filter(i => waiting.includes(i.id)).map(i => i.id);
  if (left.length > 0) {
    await supabase.from('household_shopping_list').delete().eq('household_id', householdId).in('id', left);
  } else {
    await AsyncStorage.removeItem(PUT_AWAY_KEY);
  }
  return list.filter(i => !left.includes(i.id));
}

// Items already put away in the inventory that couldn't be taken off the shared list yet
export const PUT_AWAY_KEY = 'gogood_put_away_ids';

async function loadPutAwayIds(): Promise<string[]> {
  try { return JSON.parse(await AsyncStorage.getItem(PUT_AWAY_KEY) ?? '[]'); } catch { return []; }
}

/** Take put-away items off the shared list. Returns the ones this phone took off; any
 *  missing from the result were already put away by someone else in the household. */
export async function takeOffHouseholdList(householdId: string, ids: string[]): Promise<string[]> {
  const { data, error } = await supabase
    .from('household_shopping_list')
    .delete()
    .eq('household_id', householdId)
    .in('id', ids)
    .select('id');
  if (error) {
    // The food is already saved, so remember these and take them off next time
    const waiting = await loadPutAwayIds();
    await AsyncStorage.setItem(PUT_AWAY_KEY, JSON.stringify([...new Set([...waiting, ...ids])]));
    return ids;
  }
  return (data ?? []).map((r: any) => r.id);
}

export async function addToHouseholdShoppingList(
  householdId: string,
  newItems: Omit<ShoppingItem, 'id' | 'addedAt' | 'checked'>[],
): Promise<ShoppingItem[]> {
  newItems = newItems.map(toBuyable);
  // Session is read from the phone, so a slow or failed network check can't
  // silently skip the save.
  const uid = await currentUserId();
  if (!uid) throw new Error('Not signed in');
  const existing = await loadHouseholdShoppingList(householdId);
  const toInsert = newItems.filter(
    item => !existing.some(e => e.name.toLowerCase() === item.name.toLowerCase() && !e.checked),
  );
  if (toInsert.length) {
    const rows = toInsert.map(item => ({
      household_id: householdId,
      added_by: uid,
      name: item.name,
      quantity: item.quantity ?? null,
      unit: item.unit ?? null,
      icon: item.icon ?? null,
      recipe_id: item.recipeId ?? null,
      recipe_name: item.recipeName ?? null,
    }));
    const { error } = await supabase.from('household_shopping_list').insert(rows);
    if (error) throw new Error(error.message);
  }
  return loadHouseholdShoppingList(householdId);
}

export async function toggleHouseholdShoppingItem(
  householdId: string,
  itemId: string,
  checked: boolean,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  await supabase
    .from('household_shopping_list')
    .update({
      checked,
      checked_by: checked ? (user?.id ?? null) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', itemId)
    .eq('household_id', householdId);
}

export async function updateHouseholdShoppingItem(
  householdId: string,
  itemId: string,
  updates: { name?: string; quantity?: string; unit?: string },
): Promise<void> {
  const fields: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) fields.name = updates.name;
  if (updates.quantity !== undefined) fields.quantity = updates.quantity || null;
  if (updates.unit !== undefined) fields.unit = updates.unit || null;
  await supabase
    .from('household_shopping_list')
    .update(fields)
    .eq('id', itemId)
    .eq('household_id', householdId);
}

export async function removeHouseholdShoppingItem(householdId: string, itemId: string): Promise<void> {
  await supabase
    .from('household_shopping_list')
    .delete()
    .eq('id', itemId)
    .eq('household_id', householdId);
}

export async function removeHouseholdCheckedItems(householdId: string): Promise<void> {
  await supabase
    .from('household_shopping_list')
    .delete()
    .eq('household_id', householdId)
    .eq('checked', true);
}

export async function clearHouseholdShoppingList(householdId: string): Promise<void> {
  await supabase
    .from('household_shopping_list')
    .delete()
    .eq('household_id', householdId);
}

export function subscribeToHouseholdShoppingList(
  householdId: string,
  onInsert: (item: ShoppingItem) => void,
  onUpdate: (item: ShoppingItem) => void,
  onDelete: (id: string) => void,
): RealtimeChannel {
  return supabase
    .channel(`hh-shopping-${householdId}-${Math.random().toString(36).slice(2, 10)}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'household_shopping_list',
      filter: `household_id=eq.${householdId}`,
    }, p => onInsert(rowToItem(p.new as Record<string, any>)))
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'household_shopping_list',
      filter: `household_id=eq.${householdId}`,
    }, p => onUpdate(rowToItem(p.new as Record<string, any>)))
    .on('postgres_changes', {
      event: 'DELETE', schema: 'public', table: 'household_shopping_list',
      filter: `household_id=eq.${householdId}`,
    }, p => onDelete(p.old?.id))
    .subscribe();
}
