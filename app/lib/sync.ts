import { supabase } from './supabase';

export interface SyncItem {
  id: number; icon: string; name: string; baseName: string; batch: number;
  qty: string; expiryDate: string; expires: string; badge: string; days: number;
  protein: number; carbs: number; fat: number; cal: number;
  qtyNum: number; unit: string; category: string; addedAt: number;
  foodCategory?: string; servingSize?: string;
  ownerId?: string;
}

// ── Item identity ────────────────────────────────────────────────────────────
// Item ids are only unique per person, so in a shared household an item is
// identified by its owner + id. New items get ids that won't clash with anyone's.

export function itemKey(item: { id: number; ownerId?: string }, me: string): string {
  return `${item.ownerId || me}:${item.id}`;
}

let lastIdIssued = 0;
export function newItemId(): number {
  // About 1.7e15 today; stays well under JavaScript's safe-integer limit
  let id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  if (id <= lastIdIssued) id = lastIdIssued + 1;
  lastIdIssued = id;
  return id;
}

function toRow(item: SyncItem, userId: string) {
  return {
    id:            item.id,
    user_id:       item.ownerId || userId,
    icon:          item.icon,
    name:          item.name,
    base_name:     item.baseName,
    batch:         item.batch,
    qty:           item.qty,
    expiry_date:   item.expiryDate,
    expires:       item.expires,
    badge:         item.badge,
    days:          item.days,
    protein:       item.protein,
    carbs:         item.carbs,
    fat:           item.fat,
    cal:           item.cal,
    qty_num:       item.qtyNum,
    unit:          item.unit,
    category:      item.category,
    added_at:      item.addedAt,
    food_category: item.foodCategory ?? null,
    serving_size:  item.servingSize  ?? null,
    updated_at:    new Date().toISOString(),
  };
}

export function fromRow(row: any): SyncItem {
  return {
    id:           row.id,
    icon:         row.icon,
    name:         row.name,
    baseName:     row.base_name,
    batch:        row.batch,
    qty:          row.qty,
    expiryDate:   row.expiry_date,
    expires:      row.expires,
    badge:        row.badge as any,
    days:         row.days,
    protein:      Number(row.protein),
    carbs:        Number(row.carbs),
    fat:          Number(row.fat),
    cal:          Number(row.cal),
    qtyNum:       row.qty_num,
    unit:         row.unit,
    category:     row.category as any,
    addedAt:      row.added_at,
    foodCategory: row.food_category ?? undefined,
    servingSize:  row.serving_size  ?? undefined,
    ownerId:      row.user_id       ?? undefined,
  };
}

// What the server last had for each item (owner:id → row contents), so a push only
// sends items that actually changed. That matters in a household: re-sending a
// partner's untouched item could overwrite an edit they just made.
const synced = new Map<string, string>();
let syncedFor = '';

const rowSignature = (row: Record<string, unknown>) => {
  const { updated_at, ...rest } = row as any;
  return JSON.stringify(rest);
};

function resetIfNewUser(userId: string) {
  if (syncedFor !== userId) { synced.clear(); syncedFor = userId; partnerKeysLastPush = null; }
}

/** Record a row the server just sent us (pull or realtime), so we don't echo it back. */
export function markSynced(row: any, userId: string) {
  resetIfNewUser(userId);
  if (!row || row.id == null || !row.user_id) return;
  synced.set(`${row.user_id}:${row.id}`, rowSignature({ ...toRow(fromRow(row), userId), household_id: row.household_id ?? null }));
}

/** Forget a row the server deleted (realtime). */
export function forgetSynced(id: number, ownerId: string) {
  synced.delete(`${ownerId}:${id}`);
}

// Partner items present in the inventory screen's last push. Only that screen's
// live list may delete a partner's item, and only one it had and then removed.
let partnerKeysLastPush: Set<string> | null = null;

// Push the local list to Supabase: send changed items, delete removed ones.
// In a household, items you own are tagged with the household; partner items you
// edit are saved back to their owner's row. Pass deletePartnerItems only from the
// inventory screen, whose list is kept live by realtime updates.
export async function pushItems(
  items: SyncItem[], userId: string, householdId?: string,
  opts: { deletePartnerItems?: boolean } = {},
): Promise<void> {
  if (!userId) return;
  resetIfNewUser(userId);
  try {
    const list = householdId ? items : items.filter(i => !i.ownerId || i.ownerId === userId);

    const changed: any[] = [];
    for (const i of list) {
      const row = { ...toRow(i, userId), household_id: householdId ?? null };
      const key = `${row.user_id}:${row.id}`;
      const sig = rowSignature(row);
      const isPartners = row.user_id !== userId;
      // Only save a partner's item if we've seen the server's copy this session;
      // otherwise an old copy on this phone could undo their changes.
      if (isPartners && !synced.has(key)) continue;
      if (synced.get(key) !== sig) changed.push({ row, key, sig });
    }
    if (changed.length > 0) {
      const { error } = await supabase.from('food_items').upsert(changed.map(c => c.row), { onConflict: 'id,user_id' });
      if (!error) for (const c of changed) synced.set(c.key, c.sig);
    }

    // My own rows that are no longer on this phone
    const myIds = new Set(list.filter(i => !i.ownerId || i.ownerId === userId).map(i => i.id));
    const { data: remote } = await supabase.from('food_items').select('id').eq('user_id', userId);
    if (remote) {
      const toDelete = remote.filter(r => !myIds.has(r.id)).map(r => r.id);
      if (toDelete.length > 0) {
        const { error } = await supabase.from('food_items').delete().eq('user_id', userId).in('id', toDelete);
        if (!error) for (const id of toDelete) synced.delete(`${userId}:${id}`);
      }
    }

    // Partner items removed here (used up, thrown out, deleted)
    if (opts.deletePartnerItems) {
      const partnerNow = new Set(
        householdId ? list.filter(i => i.ownerId && i.ownerId !== userId).map(i => itemKey(i, userId)) : [],
      );
      if (householdId && partnerKeysLastPush) {
        for (const key of partnerKeysLastPush) {
          if (partnerNow.has(key)) continue;
          const sep = key.indexOf(':');
          const owner = key.slice(0, sep), id = Number(key.slice(sep + 1));
          const { error } = await supabase.from('food_items').delete()
            .eq('user_id', owner).eq('id', id).eq('household_id', householdId);
          if (!error) synced.delete(key);
        }
      }
      partnerKeysLastPush = householdId ? partnerNow : null;
    }
  } catch (e) { console.error('[sync] pushItems failed', e); }
}

/** Call when household membership changes, so partner items dropped from the list aren't deleted. */
export function resetPartnerTracking() {
  partnerKeysLastPush = null;
}

// Pull items from Supabase. Returns null if fetch fails (keep local data).
export async function pullItems(userId: string, householdId?: string): Promise<SyncItem[] | null> {
  if (!userId) return null;
  try {
    // In a household: everything in the household, plus my own items that haven't
    // been tagged with it yet (they get tagged on the next push).
    // On my own: all my items, including any still tagged with a household I left.
    const { data, error } = householdId
      ? await supabase.from('food_items').select('*')
          .or(`household_id.eq.${householdId},and(user_id.eq.${userId},household_id.is.null)`)
      : await supabase.from('food_items').select('*').eq('user_id', userId);
    if (error || !data) return null;
    resetIfNewUser(userId);
    for (const row of data) markSynced(row, userId);
    return data.map(fromRow);
  } catch { return null; }
}
