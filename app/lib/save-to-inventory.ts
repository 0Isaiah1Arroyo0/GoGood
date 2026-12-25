// The one place that adds several foods to the inventory at once. Used after a receipt
// or photo scan, and when groceries are put away from the shopping list.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { newItemId, pushItems, type SyncItem } from './sync';
import { HOUSEHOLD_KEY } from './household';
import { rescheduleExpiryNotifications } from './notifications';

const ITEMS_KEY = 'gogood_items';

/** How many foods the free plan can hold. */
export const FREE_ITEM_LIMIT = 10;

type Listener = (added: SyncItem[], removedIds: number[]) => void;
const listeners = new Set<Listener>();

/** The inventory screen keeps its own copy of the list, so it listens for these changes. */
export function onInventorySaved(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export async function loadInventory(): Promise<SyncItem[]> {
  return JSON.parse(await AsyncStorage.getItem(ITEMS_KEY) ?? '[]');
}

/** Saves the new foods along with everything already in the inventory. Throws if the
 *  phone couldn't save; a missing connection is fine, they sync later. */
export async function saveToInventory(newItems: SyncItem[], userId?: string): Promise<SyncItem[]> {
  const existing = await loadInventory();
  // Two foods can't share an id, or one would replace the other
  const used = new Set(existing.map(i => i.id));
  const added = newItems.map(i => {
    const id = used.has(i.id) ? newItemId() : i.id;
    used.add(id);
    return { ...i, id };
  });
  await store([...existing, ...added], userId);
  listeners.forEach(fn => fn(added, []));
  return added;
}

/** Takes foods back out, when someone else in the household had already put them away. */
export async function takeBackFromInventory(ids: number[], userId?: string): Promise<void> {
  if (ids.length === 0) return;
  const gone = new Set(ids);
  await store((await loadInventory()).filter(i => !gone.has(i.id)), userId);
  listeners.forEach(fn => fn([], ids));
}

async function store(all: SyncItem[], userId?: string): Promise<void> {
  await AsyncStorage.setItem(ITEMS_KEY, JSON.stringify(all));

  if (userId) {
    // Send the whole kitchen, not just the new items: the sync treats anything
    // missing from the list as removed, which would wipe the rest on the server.
    const householdId = await AsyncStorage.getItem(HOUSEHOLD_KEY).catch(() => null);
    pushItems(all, userId, householdId ?? undefined).catch(() => {});
  }

  const foods = all
    .filter(i => i.expiryDate)
    .map(i => ({ id: Number(i.id), name: i.baseName || i.name, icon: i.icon, expiryDate: i.expiryDate }));
  AsyncStorage.getItem('gogood_notifs')
    .then(v => rescheduleExpiryNotifications(foods, v ? JSON.parse(v).expiry !== false : true))
    .catch(() => {});
}
