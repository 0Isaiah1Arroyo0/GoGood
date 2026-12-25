import Ionicons from '@expo/vector-icons/Ionicons';
import { SHOW_STORE_ACCOUNTS } from '@/constants/features';
import EdgeFade from '@/components/edge-fade';
import { useTabBarSpace } from '@/components/tab-bar-space';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Animated, Alert, AppState, Linking, Share, TextInput, LayoutAnimation,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme, type ThemeColors } from '../context/theme';
import { useAppDrawer } from '../components/AppDrawer';
import { HOUSEHOLD_KEY } from '../lib/household';
import { supabase } from '../lib/supabase';

import {
  type ShoppingItem,
  loadShoppingList, toggleShoppingItem,
  removeCheckedItems, persistShoppingList, addToShoppingList, restorePersonalShoppingList, alreadyOnList,
  loadHouseholdShoppingList, addToHouseholdShoppingList,
  toggleHouseholdShoppingItem, removeHouseholdCheckedItems,
  clearHouseholdShoppingList, subscribeToHouseholdShoppingList,
  updateShoppingItem, updateHouseholdShoppingItem,
  removeShoppingItem, removeHouseholdShoppingItem,
  removeShoppingItems, takeOffHouseholdList,
} from '../lib/shopping-list';
import { aisleFor, AISLES, parseQuickAdd, UNIT_CHOICES, unitWarning } from '../lib/shopping-helpers';
import { FREE_ITEM_LIMIT, loadInventory, saveToInventory, takeBackFromInventory } from '../lib/save-to-inventory';
import { guessDate, guessLocation, haveNote, isFood, sameFood, toInventoryItem } from '../lib/inventory-match';
import { friendlyDate, fromISODate, type Location } from '../lib/add-helpers';
import type { SyncItem } from '../lib/sync';
import { useAuth } from '../context/auth';
import { useSubscription } from '../context/subscription';
import DateQuickPick from '@/components/date-quick-pick';

import { raised, raisedGreen } from '@/components/raised';
import BottomSheet from '@/components/bottom-sheet';
import { showAlert } from '@/components/dialog';

// The household this account is really in, according to the server. The id
// saved on the phone can go stale (household deleted or re-created), and then
// every save to the shared list is quietly rejected. undefined = couldn't check.
async function confirmHouseholdId(saved: string | null): Promise<string | null | undefined> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return undefined;
  const { data, error } = await supabase.from('household_members').select('household_id').eq('user_id', uid).limit(1);
  if (error) return undefined;
  const real: string | null = data?.[0]?.household_id ?? null;
  if (real !== saved) {
    if (real) await AsyncStorage.setItem(HOUSEHOLD_KEY, real);
    else await AsyncStorage.removeItem(HOUSEHOLD_KEY);
  }
  return real;
}

type SortMode = 'aisle' | 'recipe' | 'alpha';
const SORT_KEY = 'gogood_shopping_sort';
const SORTS: SortMode[] = ['aisle', 'recipe', 'alpha'];
const SORT_LABEL: Record<SortMode, string> = { aisle: 'By aisle', recipe: 'By recipe', alpha: 'A–Z' };

// Where something goes when it's put away. 'skip' = leave it out of the inventory.
type Spot = Location | 'skip';
const SPOTS: Spot[] = ['fridge', 'freezer', 'pantry', 'skip'];
const SPOT_LABEL: Record<Spot, string> = { fridge: 'Fridge', freezer: 'Freezer', pantry: 'Pantry', skip: "Don't add" };

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Stores you can order from. Each opens the store's own search for an item,
// where it can go straight into that store's cart.
const STORES: { key: string; name: string; sub: string; search: (q: string) => string }[] = [
  { key: 'instacart', name: 'Instacart',    sub: 'Delivery from most local stores', search: q => `https://www.instacart.com/store/s?k=${q}` },
  { key: 'walmart',   name: 'Walmart',      sub: 'Pickup or delivery',              search: q => `https://www.walmart.com/search?q=${q}` },
  { key: 'kroger',    name: 'Kroger',       sub: 'Pickup or delivery',              search: q => `https://www.kroger.com/search?query=${q}` },
  { key: 'target',    name: 'Target',       sub: 'Drive up or same-day delivery',   search: q => `https://www.target.com/s?searchTerm=${q}` },
  { key: 'amazon',    name: 'Amazon Fresh', sub: 'Delivery',                        search: q => `https://www.amazon.com/s?k=${q}&i=amazonfresh` },
  { key: 'publix',    name: 'Publix',       sub: 'Delivery through Instacart',      search: q => `https://delivery.publix.com/store/publix/s?k=${q}` },
  { key: 'foodlion',  name: 'Food Lion',    sub: 'Food Lion To Go',                 search: q => `https://shop.foodlion.com/search?search_term=${q}` },
  { key: 'costco',    name: 'Costco',       sub: 'Same-day delivery',               search: q => `https://www.costco.com/CatalogSearch?keyword=${q}` },
];


const EVERYTHING_ELSE = 'Everything else';

// "1 bunch", "2 lbs"; a plain count is just the number
const ONE: Record<string, string> = { bunches: 'bunch', boxes: 'box', loaves: 'loaf' };
function amountText(item: ShoppingItem): string {
  if (!item.quantity) return '';
  const unit = item.unit ?? '';
  if (!unit || /^(count|ct)$/i.test(unit)) return item.quantity;
  return `${item.quantity} ${item.quantity === '1' ? ONE[unit] ?? unit.replace(/s$/, '') : unit}`;
}

/** "Dec 30", with the year once it's not this one. */
function shortDate(iso: string): string {
  const d = fromISODate(iso);
  if (!d) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

function groupByRecipe(items: ShoppingItem[]): Map<string, ShoppingItem[]> {
  const map = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    const key = item.recipeName || EVERYTHING_ELSE;
    const group = map.get(key) ?? [];
    group.push(item);
    map.set(key, group);
  }
  return map;
}

function buildShareText(items: ShoppingItem[]): string {
  const unchecked = items.filter(i => !i.checked);
  const done      = items.filter(i => i.checked);
  const lines: string[] = ['Shopping list\n'];
  for (const item of unchecked) {
    const qty = item.quantity ? ` — ${item.quantity}${item.unit ? ' ' + item.unit : ''}` : '';
    lines.push(`☐ ${item.name}${qty}`);
  }
  if (done.length) {
    lines.push('\nGot it:');
    for (const item of done) lines.push(`✓ ${item.name}`);
  }
  return lines.join('\n');
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ShoppingScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // room for the floating bottom bar
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { menuBtn, drawerEl } = useAppDrawer();

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [addVisible, setAddVisible]   = useState(false);
  const [newName, setNewName]         = useState('');
  const [newQty, setNewQty]           = useState('');
  const [newUnit, setNewUnit]         = useState('');
  const [nameError, setNameError]     = useState(false);
  const [editingId, setEditingId]     = useState<string | null>(null);
  const [sortMode, setSortMode]       = useState<SortMode>('aisle');
  const [recentNames, setRecentNames] = useState<string[]>([]); // recently used-up items, as suggestions
  const [inventory, setInventory]     = useState<SyncItem[]>([]); // food at home, for the "You have" notes
  const [loadState, setLoadState]     = useState<'loading' | 'ok' | 'failed'>('loading');

  // Quick add
  const [quickText, setQuickText] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const quickRef = useRef<TextInput>(null);

  // Put away: choices made in the sheet, by shopping item id. Anything not here uses the guess.
  const [awayOpen, setAwayOpen]     = useState(false);
  const [awaySpot, setAwaySpot]     = useState<Record<string, Spot>>({});
  const [awayDate, setAwayDate]     = useState<Record<string, string>>({});
  const [awayDateOpen, setAwayDateOpen] = useState<string | null>(null);
  const [putting, setPutting]       = useState(false);
  const puttingRef = useRef(false); // set right away, so a double tap can't save twice
  const [toast, setToast]           = useState<{ text: string; link: boolean } | null>(null);
  const { user } = useAuth();
  const { isPremium, isHouseholdJoiner, showPaywall } = useSubscription();

  // Share — a single full-screen, opaque flow. `null` closed; otherwise which
  // page is showing. No bottom sheet / pass-through backdrop over the list.
  const [shareView, setShareView] = useState<null | 'menu' | 'image' | 'text' | 'order' | 'store'>(null);
  const [orderStore, setOrderStore] = useState<string | null>(null);
  const [orderedIds, setOrderedIds] = useState<Set<string>>(new Set()); // items the user said they added to the chosen store's cart
  const router = useRouter();
  const [capturing, setCapturing] = useState(false);
  const previewRef       = useRef<View>(null);

  const screenFade      = useRef(new Animated.Value(0)).current;
  const screenSlide     = useRef(new Animated.Value(24)).current;
  const heroScale       = useRef(new Animated.Value(0.94)).current;
  const cardsOpacity    = useRef(new Animated.Value(0)).current;
  const cardsTranslateY = useRef(new Animated.Value(20)).current;

  useFocusEffect(useCallback(() => {
    screenFade.setValue(0); screenSlide.setValue(24);
    heroScale.setValue(0.94); cardsOpacity.setValue(0); cardsTranslateY.setValue(20);
    Animated.parallel([
      Animated.timing(screenFade,  { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.spring(screenSlide, { toValue: 0, damping: 24, stiffness: 200, useNativeDriver: true }),
      Animated.spring(heroScale,   { toValue: 1, damping: 16, stiffness: 200, useNativeDriver: true }),
    ]).start();
    setTimeout(() => {
      Animated.parallel([
        Animated.timing(cardsOpacity,    { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(cardsTranslateY, { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: true }),
      ]).start();
    }, 100);
    AsyncStorage.getItem(SORT_KEY).then(v => { if (v === 'aisle' || v === 'recipe' || v === 'alpha') setSortMode(v); }).catch(() => {});
    AsyncStorage.getItem('gogood_gone_good').then(raw => {
      const seen = new Set<string>();
      const names: string[] = [];
      for (const e of (raw ? JSON.parse(raw) : []) as { name?: string }[]) {
        const n = (e.name ?? '').trim();
        if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); names.push(n); }
        if (names.length >= 40) break;
      }
      setRecentNames(names);
    }).catch(() => {});
    loadInventory().then(setInventory).catch(() => {});
    AsyncStorage.getItem(HOUSEHOLD_KEY).then(async savedId => {
      const checked = await confirmHouseholdId(savedId).catch(() => undefined);
      const hhId = checked === undefined ? savedId : checked;
      setHouseholdId(hhId);
      // Bring back the list saved to the account (after a fresh sign-in)
      await restorePersonalShoppingList().catch(() => {});
      if (!hhId) { setItems(await loadShoppingList()); setLoadState('ok'); return; }
      // In a household the list is shared. Anything on this phone's own list (from
      // before joining, or added somewhere that saved it locally) moves onto it.
      const personal = (await loadShoppingList()).filter(i => !i.checked);
      if (personal.length > 0) {
        try {
          await addToHouseholdShoppingList(hhId, personal.map(({ name, quantity, unit, icon, recipeId, recipeName }) =>
            ({ name, quantity, unit, icon, recipeId, recipeName })));
          await persistShoppingList([]);
        } catch {
          // Couldn't reach the shared list; keep them on the phone and try next time.
        }
      }
      try {
        setItems(await loadHouseholdShoppingList(hhId));
        setLoadState('ok');
      } catch {
        setLoadState('failed'); // no connection: keep showing what's here
      }
    });
  }, []));

  // The "added to Inventory" message goes away by itself
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Household realtime subscription ──────────────────────────────────────

  useEffect(() => {
    if (!householdId) return;
    const ch = subscribeToHouseholdShoppingList(
      householdId,
      item => setItems(prev => prev.some(i => i.id === item.id) ? prev : [...prev, item]),
      item => setItems(prev => prev.map(i => i.id === item.id ? item : i)),
      id   => setItems(prev => prev.filter(i => i.id !== id)),
    );
    return () => { supabase.removeChannel(ch); };
  }, [householdId]);

  // ── Add ───────────────────────────────────────────────────────────────────

  const openEdit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setNewName(item.name); setNewQty(item.quantity ?? ''); setNewUnit(item.unit ?? '');
    setNameError(false);
    setAddVisible(true);
  };

  /** Adds one item. Says "already on your list" next to the field instead of a pop-up. */
  const addItem = async (item: { name: string; quantity?: string; unit?: string }): Promise<boolean> => {
    setQuickNote('');
    try {
      const dupes = await alreadyOnList(householdId, [item]).catch(() => new Set<string>());
      if (dupes.size > 0) {
        setQuickNote(`${item.name} is already on your list`);
        return true;
      }
      const next = householdId
        ? await addToHouseholdShoppingList(householdId, [item])
        : await addToShoppingList([item]);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setItems(next);
      return true;
    } catch (e) {
      console.warn('[shopping] add failed', e);
      showAlert("Couldn't add that", 'Check your internet connection and try again.');
      return false;
    }
  };

  // Clears the field right away so the next item can be typed while this one saves
  const handleQuickAdd = async () => {
    const typed = quickText;
    const item = parseQuickAdd(typed);
    quickRef.current?.focus();
    if (!item.name) return;
    setQuickText('');
    if (!(await addItem(item))) setQuickText(now => now || typed);
  };

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) { setNameError(true); return; }
    const quantity = newQty.trim();
    const unit = newUnit.trim();
    if (editingId) {
      const updates = { name, quantity, unit };
      setItems(prev => prev.map(i => i.id === editingId ? { ...i, name, quantity: quantity || undefined, unit: unit || undefined } : i));
      if (householdId) await updateHouseholdShoppingItem(householdId, editingId, updates);
      else setItems(await updateShoppingItem(editingId, updates));
      setAddVisible(false);
    }
  };

  const handleDelete = async () => {
    if (!editingId) return;
    const id = editingId;
    setAddVisible(false);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setItems(prev => prev.filter(i => i.id !== id));
    if (householdId) await removeHouseholdShoppingItem(householdId, id);
    else setItems(await removeShoppingItem(id));
  };

  // Order: open the item in the chosen store's search, in the store's app or Safari.
  // (A browser sheet over the app cut off store cookie pop-ups, and kept its own cart
  // apart from the one in Safari.) We can't see the store's cart, so ask on return.
  const markOrdered = (id: string, added: boolean) => setOrderedIds(prev => {
    const next = new Set(prev);
    if (added) next.add(id); else next.delete(id);
    return next;
  });
  const awayRef = useRef<{ item: ShoppingItem; store: string; left: boolean } | null>(null);
  const orderItem = async (item: ShoppingItem) => {
    const store = STORES.find(st => st.key === orderStore);
    if (!store) return;
    awayRef.current = { item, store: store.name, left: false };
    const wasAdded = orderedIds.has(item.id);
    markOrdered(item.id, false); // starts clear: only "Yes, I added it" ticks it
    try {
      await Linking.openURL(store.search(encodeURIComponent(item.name)));
    } catch {
      awayRef.current = null;
      markOrdered(item.id, wasAdded);
      showAlert(`Couldn't open ${store.name}`, 'Check your internet connection and try again.');
    }
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', state => {
      const away = awayRef.current;
      if (!away) return;
      if (state === 'background') { away.left = true; return; }
      if (state !== 'active' || !away.left) return;
      awayRef.current = null;
      const { item, store } = away;
      timer = setTimeout(() => showAlert(`Did you add ${item.name} to your ${store} cart?`, undefined, [
        { text: 'Yes, I added it', icon: 'checkmark', onPress: () => markOrdered(item.id, true) },
        { text: 'Not yet', style: 'cancel', onPress: () => markOrdered(item.id, false) },
      ]), 350);
    });
    return () => { sub.remove(); clearTimeout(timer); };
  }, []);

  const changeSort = (mode: SortMode) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSortMode(mode);
    AsyncStorage.setItem(SORT_KEY, mode).catch(() => {});
  };

  const nextSort = () => changeSort(SORTS[(SORTS.indexOf(sortMode) + 1) % SORTS.length]);

  const qtyStep = (delta: number) => {
    const n = parseFloat(newQty) || 0;
    const next = Math.max(0, Math.round((n + delta) * 100) / 100);
    setNewQty(next ? String(next) : '');
  };

  // ── Share ─────────────────────────────────────────────────────────────────

  const captureAndShare = async () => {
    if (!previewRef.current || capturing) return;
    setCapturing(true);
    try {
      const uri = await captureRef(previewRef, { format: 'png', quality: 1, result: 'tmpfile' });
      // Share BEFORE closing the modal — the native share sheet appears on top regardless,
      // and closing the modal first can prevent the share sheet from appearing on some devices.
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Share shopping list',
        UTI: 'public.png',
      });
      setShareView(null);
    } catch {
      // user cancelled or share unavailable — leave the preview open so they can retry
    } finally {
      setCapturing(false);
    }
  };

  const shareAsChecklist = async () => {
    try {
      await Share.share({ message: buildShareText(items) });
      setShareView(null);
    } catch { /* user cancelled — leave the preview open */ }
  };

  // ── List actions ─────────────────────────────────────────────────────────

  const handleToggle = async (id: string) => {
    if (householdId) {
      const item = items.find(i => i.id === id);
      if (!item) return;
      // Optimistic update; realtime subscription will confirm
      setItems(prev => prev.map(i => i.id === id ? { ...i, checked: !i.checked } : i));
      await toggleHouseholdShoppingItem(householdId, id, !item.checked);
    } else {
      setItems(await toggleShoppingItem(id));
    }
  };

  // ── Put away ─────────────────────────────────────────────────────────────

  const spotFor = (item: ShoppingItem): Spot => awaySpot[item.id] ?? (isFood(item.name) ? guessLocation(item.name) : 'skip');
  // Moving something changes its estimated date, unless a date was picked
  const dateFor = (item: ShoppingItem, spot: Location) => awayDate[item.id] ?? guessDate(item.name, spot);

  const openPutAway = () => {
    setAwaySpot({}); setAwayDate({}); setAwayDateOpen(null);
    setAwayOpen(true);
  };

  const nextSpot = (item: ShoppingItem) => {
    const next = SPOTS[(SPOTS.indexOf(spotFor(item)) + 1) % SPOTS.length];
    setAwaySpot(prev => ({ ...prev, [item.id]: next }));
    if (next === 'skip') setAwayDateOpen(open => (open === item.id ? null : open));
  };

  // Inventory first, then the shopping list, so nothing is lost if a step fails.
  const putAway = async () => {
    if (puttingRef.current) return;
    puttingRef.current = true;
    setPutting(true);
    try {
      // Someone else in the household may have put some of these away already
      let onList: ShoppingItem[];
      try {
        onList = householdId
          ? await Promise.race([
              loadHouseholdShoppingList(householdId),
              new Promise<never>((_, fail) => setTimeout(() => fail(new Error('Too slow')), 8000)), // weak signal
            ])
          : await loadShoppingList();
      } catch {
        showAlert("Couldn't put these away", 'Your household shares this list, so this needs the internet. Nothing changed. Try again when you have a connection.');
        return;
      }
      const still = new Set(onList.map(i => i.id));
      const batch = items.filter(i => i.checked && still.has(i.id));
      if (batch.length === 0) {
        setItems(onList); setAwayOpen(false);
        setToast({ text: 'Someone already put these away', link: true });
        return;
      }

      const food = batch.flatMap(item => {
        const spot = spotFor(item);
        return spot === 'skip' ? [] : [{ listId: item.id, saved: toInventoryItem(item, spot, dateFor(item, spot)) }];
      });

      if (food.length > 0 && !isPremium && !isHouseholdJoiner && (await loadInventory()).length + food.length > FREE_ITEM_LIMIT) {
        setAwayOpen(false);
        setTimeout(() => showPaywall(), 400); // once the sheet has slid away
        return;
      }

      let saved: SyncItem[] = [];
      try {
        if (food.length > 0) saved = await saveToInventory(food.map(f => f.saved), user?.id);
      } catch {
        showAlert("Couldn't put these away", 'Nothing was added and your shopping list is the same. Please try again.');
        return;
      }

      const ids = batch.map(i => i.id);
      let added = saved.length;
      if (householdId) {
        // Both phones saving at the same moment: only the one that takes an item off the list keeps it
        const mine = new Set(await takeOffHouseholdList(householdId, ids));
        const theirs = saved.filter((_, n) => !mine.has(food[n].listId)).map(i => i.id);
        await takeBackFromInventory(theirs, user?.id);
        added -= theirs.length;
      } else {
        await removeShoppingItems(ids);
      }

      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setItems(prev => prev.filter(i => !ids.includes(i.id)));
      setInventory(await loadInventory());
      setAwayOpen(false);
      setToast(added > 0 ? { text: `${added} added to Inventory`, link: true }
        : saved.length > 0 ? { text: 'Someone already put these away', link: true }
        : { text: 'Cleared from your list', link: false });
    } catch (e) {
      console.warn('[shopping] put away failed', e);
      showAlert('Something went wrong', 'Check your Inventory and shopping list before trying again.');
    } finally {
      puttingRef.current = false;
      setPutting(false);
    }
  };

  const handleClearChecked = async () => {
    const count = items.filter(i => i.checked).length;
    if (!count) return;
    showAlert(
      `Remove ${count} checked item${count !== 1 ? 's' : ''}?`,
      undefined,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove', style: 'destructive', onPress: async () => {
            if (householdId) {
              await removeHouseholdCheckedItems(householdId);
              setItems(await loadHouseholdShoppingList(householdId).catch(() => items));
            } else {
              setItems(await removeCheckedItems());
            }
          },
        },
      ],
    );
  };

  const handleClearAll = () => {
    if (!items.length) return;
    showAlert('Clear entire shopping list?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear all', style: 'destructive', onPress: async () => {
          if (householdId) {
            await clearHouseholdShoppingList(householdId);
          } else {
            await persistShoppingList([]);
          }
          setItems([]);
        },
      },
    ]);
  };

  // ── Derived ──────────────────────────────────────────────────────────────

  const unchecked    = items.filter(i => !i.checked);
  const checked      = items.filter(i => i.checked);
  const byName = (a: ShoppingItem, b: ShoppingItem) => a.name.localeCompare(b.name);
  const sections: [string, ShoppingItem[]][] = sortMode === 'alpha'
    ? [['A to Z', [...unchecked].sort(byName)]]
    : sortMode === 'recipe'
      ? [...groupByRecipe(unchecked).entries()].sort(([a], [b]) => (a === EVERYTHING_ELSE ? 1 : b === EVERYTHING_ELSE ? -1 : 0))
      : AISLES
          .map(aisle => [aisle, unchecked.filter(i => aisleFor(i.name) === aisle).sort(byName)] as [string, ShoppingItem[]])
          .filter(([, list]) => list.length > 0);
  // Up to 3 things used up lately that aren't on the list or still at home
  const suggestions = useMemo(() => {
    const out: string[] = [];
    for (const n of recentNames) {
      if (out.length === 3) break;
      if (out.some(o => sameFood(o, n)) || items.some(i => sameFood(i.name, n)) || inventory.some(i => sameFood(i.baseName || i.name, n))) continue;
      out.push(n);
    }
    return out;
  }, [recentNames, items, inventory]);
  const notes = useMemo(() => new Map(items.map(i => {
    const have = haveNote(i.name, inventory);
    return [i.id, have ? { text: have, have: true } : i.recipeName ? { text: `For ${i.recipeName}`, have: false } : null] as const;
  })), [items, inventory]);
  const checkedCount = checked.length;
  const awayFood = awayOpen ? checked.filter(i => spotFor(i) !== 'skip').length : 0;

  // Card preview — cap at 12 items to fit the card
  const CARD_MAX    = 12;
  const cardItems   = unchecked.slice(0, CARD_MAX);
  const cardOverflow = Math.max(0, unchecked.length - CARD_MAX);
  const dateStr     = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // Shared card contents — rendered inside the off-screen capture target and the
  // image preview in the share sheet.
  const renderShareCard = () => (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <Text style={styles.cardBrand}>go<Text style={{ color: '#6DD4B0' }}>good</Text></Text>
        <Text style={styles.cardDate}>{dateStr}</Text>
      </View>
      <Text style={styles.cardTitle}>Shopping list</Text>
      <Text style={styles.cardSub}>{unchecked.length} item{unchecked.length !== 1 ? 's' : ''} to get</Text>
      <View style={styles.cardItemsContainer}>
        {cardItems.map((item, i) => (
          <View key={item.id} style={[styles.cardItemRow, i > 0 && styles.cardItemRowBorder]}>
            <View style={styles.cardCheckbox} />
            <Text style={styles.cardItemName} numberOfLines={1}>
              {item.name}
              {item.quantity ? <Text style={styles.cardItemQty}>  {item.quantity}{item.unit ? ` ${item.unit}` : ''}</Text> : null}
            </Text>
          </View>
        ))}
        {cardOverflow > 0 && (
          <View style={[styles.cardItemRow, styles.cardItemRowBorder]}>
            <Text style={styles.cardOverflow}>and {cardOverflow} more</Text>
          </View>
        )}
      </View>
    </>
  );

  // ── Render ────────────────────────────────────────────────────────────────

  const renderRow = (item: ShoppingItem, done: boolean, first: boolean) => {
    const note = done ? null : notes.get(item.id);
    return (
    <TouchableOpacity
      key={item.id}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      style={[styles.itemRow, !first && styles.itemRowBorder]}
      onPress={() => handleToggle(item.id)}
      onLongPress={() => openEdit(item)}
      delayLongPress={350}
      activeOpacity={0.7}
    >
      <View style={[styles.checkbox, done && styles.checkboxChecked]}>
        {done ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemName, done && styles.itemNameDone]} numberOfLines={2}>{item.name}</Text>
        {note ? <Text style={[styles.itemNote, { color: note.have ? colors.amberText : colors.accentText }]} numberOfLines={1}>{note.text}</Text> : null}
      </View>
      {item.quantity && !done ? (
        <Text style={styles.itemMeta}>{amountText(item)}</Text>
      ) : null}
    </TouchableOpacity>
    );
  };

  const suggestionChips = suggestions.length > 0 && (
    <View>
      <Text style={styles.recentTitle}>Recently used up</Text>
      <View style={styles.chipWrap}>
        {suggestions.map(n => (
          <TouchableOpacity key={n} style={[styles.chip, { backgroundColor: colors.chipBg }]} onPress={() => addItem({ name: n })} activeOpacity={0.8} accessibilityLabel={`Add ${n}`}>
            <Text style={[styles.chipText, { color: colors.accentText }]}>+ {n}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  return (
    <View style={styles.safe}>
      <StatusBar style={colors.statusBar} backgroundColor={colors.bg} />
      <Animated.View style={[styles.container, { opacity: screenFade, transform: [{ translateY: screenSlide }] }]}>

        {/* Header */}
        <Animated.View style={{ transform: [{ scale: heroScale }] }}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {menuBtn}
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.headerLogo}>
              shopping<Text style={styles.headerLogoGreen}>list</Text>
            </Text>
            {householdId && <Text style={styles.householdBadge}>Shared with your household</Text>}
          </View>
          <TouchableOpacity
            style={styles.shareBtn}
            onPress={() => setShareView('menu')}
            disabled={items.length === 0}
            accessibilityRole="button"
            accessibilityLabel="Share list"
          >
            <Ionicons name="share-outline" size={23} color={items.length === 0 ? colors.textMuted : colors.text} />
          </TouchableOpacity>
        </View>
        </Animated.View>

        <Animated.View style={{ flex: 1, opacity: cardsOpacity, transform: [{ translateY: cardsTranslateY }] }}>
        {/* Quick add, progress and sort stay put while the list scrolls */}
        <View style={styles.topBar}>
          <View style={styles.quickRow}>
            <TextInput
              ref={quickRef}
              style={styles.quickInput}
              placeholder="Add an item, like 2 lbs chicken"
              placeholderTextColor={colors.placeholder}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              accessibilityLabel="Add an item"
              value={quickText}
              onChangeText={v => { setQuickText(v); setQuickNote(''); }}
              onSubmitEditing={handleQuickAdd}
              submitBehavior="submit"
              blurOnSubmit={false}
              returnKeyType="done"
            />
            <TouchableOpacity style={styles.quickBtn} onPress={handleQuickAdd} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Add" hitSlop={6}>
              <Ionicons name="add" size={24} color={colors.btnPrimaryText} />
            </TouchableOpacity>
          </View>
          {quickNote ? <Text style={styles.quickNote} accessibilityLiveRegion="polite">{quickNote}</Text> : null}
          {items.length > 0 && (
            <View style={styles.progressRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.progressText}>Got <Text style={styles.progressCount}>{checkedCount} of {items.length}</Text></Text>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${(checkedCount / items.length) * 100}%` }]} />
                </View>
              </View>
              <TouchableOpacity style={styles.sortBtn} onPress={nextSort} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Sorted ${SORT_LABEL[sortMode]}. Tap to change.`} hitSlop={6}>
                <Text style={styles.sortText}>{SORT_LABEL[sortMode]}</Text>
                <Ionicons name="swap-vertical" size={14} color={colors.textSub} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 18, gap: 16, paddingBottom: tabSpace + (checkedCount > 0 || toast ? 90 : 24) }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {items.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>{loadState === 'failed' ? "Couldn't load your list" : loadState === 'loading' ? 'Loading your list…' : 'Your list is empty'}</Text>
                <Text style={styles.emptySub}>{loadState === 'loading' ? '' : loadState === 'failed' ? 'Your household shares this list, so it needs the internet. Check your connection and come back.' : 'Type something above, or add ingredients from a recipe.'}</Text>
                {loadState === 'ok' && suggestionChips ? <View style={{ marginTop: 28 }}>{suggestionChips}</View> : null}
              </View>
            ) : (
            <>
            {suggestionChips}

            {/* To get, grouped by the chosen sort */}
            {sections.map(([title, group]) => (
              <View key={title}>
                <Text style={styles.groupTitle}>{title} <Text style={styles.groupCount}>{group.length}</Text></Text>
                <View style={styles.group}>
                  {group.map((item, i) => renderRow(item, false, i === 0))}
                </View>
              </View>
            ))}

            {/* Already picked up */}
            {checked.length > 0 && (
              <View>
                <View style={styles.groupHeaderRow}>
                  <Text style={[styles.groupTitle, { marginBottom: 0 }]}>Got it <Text style={styles.groupCount}>{checked.length}</Text></Text>
                  <TouchableOpacity onPress={handleClearChecked} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={styles.groupAction}>Clear</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.group}>
                  {checked.map((item, i) => renderRow(item, true, i === 0))}
                </View>
              </View>
            )}

            <Text style={styles.hint}>Tap to check off. Hold to edit.</Text>
            <TouchableOpacity onPress={handleClearAll} style={styles.clearAll} accessibilityRole="button">
              <Text style={styles.groupAction}>Clear all</Text>
            </TouchableOpacity>
            </>
            )}
          </ScrollView>
          {/* Content fades out under the header, like the inventory list */}
          <EdgeFade color={colors.bg} edge="top" height={36} />
        </View>
        </Animated.View>

        {toast ? (
          <View style={[styles.toast, { bottom: tabSpace + 14 }]} accessibilityLiveRegion="polite">
            <Text style={styles.toastText}>{toast.text}</Text>
            {toast.link && (
              <TouchableOpacity style={styles.toastBtn} onPress={() => { setToast(null); router.navigate('/(tabs)' as any); }} accessibilityRole="link" accessibilityLabel="See it in Inventory">
                <Text style={styles.toastLink}>See it</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : checkedCount > 0 ? (
          <>
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: tabSpace + 86 }}>
              <EdgeFade color={colors.bg} edge="bottom" height={tabSpace + 86} />
            </View>
            <TouchableOpacity
              style={[styles.awayBar, raisedGreen(isDark), { bottom: tabSpace + 14 }]}
              onPress={openPutAway}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Text style={styles.addConfirmText}>Put away {checkedCount} item{checkedCount === 1 ? '' : 's'}</Text>
            </TouchableOpacity>
          </>
        ) : null}

        {drawerEl}
      </Animated.View>

      {/* ── Edit item ── */}
      <BottomSheet visible={addVisible} onClose={() => setAddVisible(false)}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bounces={false} style={{ flexGrow: 0 }}>
        <Text style={styles.modalTitle}>Edit item</Text>
        <Text style={styles.inputLabel}>Item name</Text>
        <TextInput
          style={[styles.input, nameError && styles.inputError]}
          placeholder="e.g. Almond milk"
          placeholderTextColor={colors.placeholder}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          value={newName}
          onChangeText={v => { setNewName(v); if (v.trim()) setNameError(false); }}
          returnKeyType="next"
        />
        {nameError ? <Text style={styles.fieldError}>Enter an item name</Text> : null}
        {/* Quantity: type it or use − / + */}
        <Text style={[styles.inputLabel, { marginTop: 14 }]}>Quantity</Text>
        <View style={styles.stepRow}>
          <TouchableOpacity style={[styles.stepBtn, raised(isDark), { backgroundColor: colors.surface }]} onPress={() => qtyStep(-1)} activeOpacity={0.8}>
            <Text style={styles.stepText}>−</Text>
          </TouchableOpacity>
          <TextInput
            style={[styles.input, styles.stepInput]}
            placeholder="–"
            placeholderTextColor={colors.placeholder}
          keyboardAppearance={isDark ? 'dark' : 'light'}
            value={newQty}
            onChangeText={v => setNewQty(v.replace(/[^0-9.\/]/g, ''))}
            keyboardType="decimal-pad"
          />
          <TouchableOpacity style={[styles.stepBtn, raised(isDark), { backgroundColor: colors.surface }]} onPress={() => qtyStep(1)} activeOpacity={0.8}>
            <Text style={styles.stepText}>+</Text>
          </TouchableOpacity>
        </View>

        {/* Unit: pick one */}
        <Text style={[styles.inputLabel, { marginTop: 14 }]}>Unit</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 6 }} keyboardShouldPersistTaps="handled">
          {(newUnit && !UNIT_CHOICES.includes(newUnit) ? [newUnit, ...UNIT_CHOICES] : UNIT_CHOICES).map(u => {
            const on = newUnit === u;
            return (
              <TouchableOpacity
                key={u}
                style={[styles.chip, raised(isDark), { backgroundColor: on ? colors.btnPrimary : colors.surface }]}
                onPress={() => setNewUnit(on ? '' : u)}
                activeOpacity={0.8}
              >
                <Text style={[styles.chipText, on && { color: 'white' }]}>{u}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {/* Soft check: a unit that doesn't usually fit this item ("1 can of butter") */}
        {(() => {
          const warn = unitWarning(newName, newUnit);
          if (!warn) return null;
          return (
            <View style={styles.unitWarn}>
              <Text style={styles.fieldNudge}>{warn.message}</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {warn.suggestions.map(u => (
                  <TouchableOpacity key={u} style={[styles.chip, raised(isDark), { backgroundColor: colors.surface }]} onPress={() => setNewUnit(u)} activeOpacity={0.8}>
                    <Text style={styles.chipText}>Use {u}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          );
        })()}
        <TouchableOpacity
          style={[styles.addConfirmBtn, raisedGreen(isDark), { backgroundColor: colors.btnPrimary }]}
          onPress={handleAdd}
          activeOpacity={0.8}
        >
          <Text style={styles.addConfirmText}>
            Save
          </Text>
        </TouchableOpacity>
        {editingId && (
          <TouchableOpacity style={[styles.footerBtn, raised(isDark), { backgroundColor: colors.surface, marginTop: 10 }]} onPress={handleDelete} activeOpacity={0.8}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.goneBadText }}>Remove from list</Text>
          </TouchableOpacity>
        )}
        </ScrollView>
      </BottomSheet>

      {/* ── Put away ── */}
      <BottomSheet visible={awayOpen} onClose={() => { if (!puttingRef.current) setAwayOpen(false); }}>
        <Text style={[styles.modalTitle, { marginBottom: 4 }]}>Put away your groceries</Text>
        <Text style={styles.awaySub}>Tap a spot or a date to change it. Dates are estimates, so check the package.</Text>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 1 }}>
          <View style={[styles.group, { marginBottom: 4 }]}>
            {checked.map((item, i) => {
              const spot = spotFor(item);
              const date = spot === 'skip' ? null : dateFor(item, spot);
              const amount = item.quantity ? `${amountText(item)} · ` : '';
              const open = awayDateOpen === item.id;
              return (
                <View key={item.id} style={[{ paddingVertical: 8 }, i > 0 && styles.itemRowBorder]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                      style={styles.awayName}
                      disabled={!date}
                      onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setAwayDateOpen(open ? null : item.id); }}
                      activeOpacity={0.7}
                      accessibilityLabel={date ? `${item.name}, good until ${friendlyDate(date)}. Tap to change the date.` : `${item.name}, won't be added`}
                    >
                      <Text style={styles.awayTitle} numberOfLines={2}>{item.name}</Text>
                      <Text style={styles.awayMeta}>
                        {date
                          ? <>{amount}good until <Text style={styles.awayDate}>{shortDate(date)}</Text></>
                          : isFood(item.name) ? "Won't be added" : "Not food, so it won't be added"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.spotBtn} onPress={() => nextSpot(item)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`${item.name}: ${SPOT_LABEL[spot]}. Tap to change.`}>
                      <Text style={[styles.spotText, spot === 'skip' && { color: colors.textSub }]}>{SPOT_LABEL[spot]}</Text>
                    </TouchableOpacity>
                  </View>
                  {open && spot !== 'skip' && (
                    <View style={{ marginTop: 6, marginBottom: 4 }}>
                      <DateQuickPick value={date} location={spot} onChange={iso => setAwayDate(prev => ({ ...prev, [item.id]: iso }))} colors={colors} isDark={isDark} />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
        <TouchableOpacity
          style={[styles.addConfirmBtn, raisedGreen(isDark), { backgroundColor: colors.btnPrimary, marginTop: 14, opacity: putting || checkedCount === 0 ? 0.6 : 1 }]}
          onPress={putAway}
          disabled={putting || checkedCount === 0}
          activeOpacity={0.85}
        >
          <Text style={styles.addConfirmText}>{putting ? 'Putting away…' : awayFood > 0 ? `Add ${awayFood} to Inventory` : 'Clear from list'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.keepBtn} onPress={() => setAwayOpen(false)} disabled={putting} activeOpacity={0.7}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textSub }}>Keep shopping</Text>
        </TouchableOpacity>
      </BottomSheet>

      {/* ── Off-screen capture target — always mounted, never interactive ── */}
      <View
        ref={previewRef}
        collapsable={false}
        pointerEvents="none"
        style={{ position: 'absolute', left: -4000, top: 0, width: 340 }}
      >
        <View style={styles.shareCard}>
          {renderShareCard()}
        </View>
      </View>

      {/* ── Share (same sheet as the rest of the app; pages switch inside it) ── */}
      <BottomSheet visible={shareView !== null} onClose={() => setShareView(null)}>
        <View style={styles.sheetHeader}>
          {shareView && shareView !== 'menu' ? (
            <TouchableOpacity onPress={() => setShareView(shareView === 'store' ? 'order' : 'menu')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.sheetBack}>‹ Back</Text>
            </TouchableOpacity>
          ) : <View />}
        </View>
        <Text style={[styles.modalTitle, { textAlign: 'center', marginBottom: 14 }]}>
          {shareView === 'image' ? 'Share as image'
            : shareView === 'text' ? 'Share as text'
            : shareView === 'order' ? 'Order items'
            : shareView === 'store' ? (STORES.find(st => st.key === orderStore)?.name ?? 'Order items')
            : 'Share your list'}
        </Text>
        {shareView === 'order' && (
          <Text style={styles.sheetSub}>Pick a store. Each item opens in the store&apos;s app or website so you can add it to your cart.</Text>
        )}
        {shareView === 'store' && (
          <Text style={styles.sheetSub}>Tap an item to find it, add it to your cart, then come back here.</Text>
        )}

        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
          {shareView === 'text' ? (
            <View style={[styles.textPreview, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.textPreviewText, { color: colors.text }]}>{buildShareText(items)}</Text>
            </View>
          ) : shareView === 'image' ? (
            <View style={styles.shareCard}>{renderShareCard()}</View>
          ) : shareView === 'order' ? (
            <View style={{ gap: 10 }}>
              {STORES.map(st => (
                <TouchableOpacity
                  key={st.key}
                  style={[styles.shareOption, raised(isDark, 'md'), { backgroundColor: colors.surface, paddingVertical: 14 }]}
                  onPress={() => { setOrderStore(st.key); setOrderedIds(new Set()); setShareView('store'); }}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{st.name}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSub, marginTop: 2 }}>{st.sub}</Text>
                  </View>
                  <Text style={{ fontSize: 20, color: colors.textMuted }}>›</Text>
                </TouchableOpacity>
              ))}
              {SHOW_STORE_ACCOUNTS && (
                <TouchableOpacity
                  onPress={() => { setShareView(null); setTimeout(() => router.push('/store-connections'), 350); }}
                  style={{ alignItems: 'center', paddingVertical: 12 }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.groupAction}>Connect a store account</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : shareView === 'store' ? (
            (() => {
              const toOrder = items.filter(i => !i.checked);
              if (toOrder.length === 0) {
                return <Text style={[styles.emptySub, { paddingVertical: 24 }]}>Nothing left to order. You&apos;ve got everything on your list.</Text>;
              }
              return (
                <View style={styles.group}>
                  {toOrder.map((item, idx) => {
                    const done = orderedIds.has(item.id);
                    return (
                      <TouchableOpacity
                        // A new key redraws the whole row, so an old tick can't stay on screen
                        key={`${item.id}-${done ? 'added' : 'open'}`}
                        style={[styles.itemRow, idx > 0 && styles.itemRowBorder]}
                        onPress={() => orderItem(item)}
                        activeOpacity={0.7}
                      >
                        <TouchableOpacity
                          style={[styles.checkbox, done && styles.checkboxChecked]}
                          onPress={() => markOrdered(item.id, !done)}
                          hitSlop={{ top: 14, bottom: 14, left: 14, right: 10 }}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: done }}
                          accessibilityLabel={`${item.name} is in my cart`}
                        >
                          {done && <Text style={{ color: 'white', fontSize: 13, fontWeight: '800' }}>✓</Text>}
                        </TouchableOpacity>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 15, fontWeight: '600', color: done ? colors.textMuted : colors.text }} numberOfLines={1}>{item.name}</Text>
                          {item.quantity ? (
                            <Text style={{ fontSize: 12, color: colors.textSub, marginTop: 2 }}>{item.quantity}{item.unit ? ` ${item.unit}` : ''}</Text>
                          ) : null}
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: done ? colors.textMuted : colors.accentText }}>{done ? 'Again' : 'Find'}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })()
          ) : (
            <View style={{ gap: 10 }}>
              {[
                { key: 'image' as const, title: 'Share as image', sub: 'A card for Messages, Instagram, Mail and more' },
                { key: 'text' as const,  title: 'Share as text',  sub: 'A checklist for Messages, Notes or Reminders' },
                { key: 'order' as const, title: 'Order items',    sub: 'Add your list to a grocery store cart' },
              ].map(o => (
                <TouchableOpacity
                  key={o.key}
                  style={[styles.shareOption, raised(isDark, 'md'), { backgroundColor: colors.surface }]}
                  onPress={() => setShareView(o.key)}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{o.title}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSub, marginTop: 2 }}>{o.sub}</Text>
                  </View>
                  <Text style={{ fontSize: 20, color: colors.textMuted }}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>

        {(shareView === 'image' || shareView === 'text') && (
          <TouchableOpacity
            style={[styles.addConfirmBtn, raisedGreen(isDark), { backgroundColor: colors.btnPrimary, marginTop: 16, opacity: capturing ? 0.6 : 1 }]}
            onPress={shareView === 'image' ? captureAndShare : shareAsChecklist}
            disabled={capturing}
            activeOpacity={0.85}
          >
            <Text style={styles.addConfirmText}>{capturing ? 'Preparing…' : 'Share'}</Text>
          </TouchableOpacity>
        )}
      </BottomSheet>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function createStyles(c: ThemeColors, isDark = false) {
  return StyleSheet.create({
    safe:      { flex: 1, backgroundColor: c.bg },
    container: { flex: 1, backgroundColor: c.bg },

    header:           { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: c.bg },
    headerLogo:       { fontSize: 24, fontWeight: '700', color: c.brand, fontFamily: 'Fraunces_600SemiBold' },
    headerLogoGreen:  { color: c.teal, fontFamily: 'Fraunces_600SemiBold' },
    householdBadge:   { fontSize: 11, color: c.textSub, marginTop: 1 },

    emptyState:  { alignItems: 'center', paddingHorizontal: 24, paddingTop: 48 },
    emptyTitle:  { fontSize: 20, fontWeight: '700', color: c.text, marginBottom: 8, fontFamily: 'Fraunces_600SemiBold' },
    emptySub:    { fontSize: 14, color: c.textSub, textAlign: 'center', lineHeight: 21 },

    groupTitle:     { fontSize: 15, fontWeight: '700', color: c.text, marginBottom: 8, marginLeft: 4 },
    groupCount:     { fontSize: 13, fontWeight: '400', color: c.textSub },
    groupHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginHorizontal: 6 },
    groupAction:    { fontSize: 13, fontWeight: '600', color: c.textSub },
    group:          { backgroundColor: c.surface, borderRadius: 16, paddingHorizontal: 14, ...raised(isDark, 'md') },

    itemRow:        { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
    itemRowBorder:  { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
    checkbox:       { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: c.textMuted, alignItems: 'center', justifyContent: 'center' },
    checkboxChecked:{ backgroundColor: c.btnPrimary, borderColor: c.btnPrimary },
    checkMark:      { fontSize: 12, color: 'white', fontWeight: '800', lineHeight: 15 },
    itemName:       { fontSize: 15, fontWeight: '500', color: c.text },
    itemNote:       { fontSize: 12, lineHeight: 16, marginTop: 1 },
    itemNameDone:   { textDecorationLine: 'line-through', color: c.textMuted },
    itemMeta:       { fontSize: 13, color: c.textSub },

    shareBtn:      { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    topBar:        { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, gap: 10 },
    quickRow:      { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: 14, paddingRight: 7, borderRadius: 14, backgroundColor: c.surface, ...raised(isDark) },
    quickInput:    { flex: 1, minWidth: 0, fontSize: 15, color: c.inputText, paddingVertical: 12 },
    quickBtn:      { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.btnPrimary },
    quickNote:     { fontSize: 12, color: c.amberText, marginLeft: 4, marginTop: -4 },
    progressRow:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
    progressText:  { fontSize: 13, color: c.textSub },
    progressCount: { fontWeight: '700', color: c.text },
    progressTrack: { height: 6, borderRadius: 3, marginTop: 5, backgroundColor: c.border, overflow: 'hidden' },
    progressFill:  { height: 6, borderRadius: 3, backgroundColor: c.btnPrimary },
    sortBtn:       { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.surface, ...raised(isDark) },
    sortText:      { fontSize: 12, fontWeight: '600', color: c.textSub },
    recentTitle:   { fontSize: 13, fontWeight: '600', color: c.text, marginBottom: 8, marginLeft: 4 },
    clearAll:      { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: -8 },

    awayBar:    { position: 'absolute', left: 16, right: 16, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.btnPrimary },
    toast:      { position: 'absolute', left: 16, right: 16, minHeight: 50, paddingLeft: 16, paddingRight: 6, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: c.btnPrimary },
    toastText:  { flex: 1, fontSize: 14, color: c.btnPrimaryText },
    toastBtn:   { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
    toastLink:  { fontSize: 14, fontWeight: '700', color: c.btnPrimaryText, textDecorationLine: 'underline' },

    awaySub:    { fontSize: 13, lineHeight: 18, color: c.textSub, marginBottom: 14 },
    awayName:   { flex: 1, minHeight: 44, justifyContent: 'center' },
    awayTitle:  { fontSize: 15, fontWeight: '600', color: c.text },
    awayMeta:   { fontSize: 12, lineHeight: 17, color: c.textSub, marginTop: 1 },
    awayDate:   { textDecorationLine: 'underline', color: c.accentText },
    spotBtn:    { minHeight: 44, minWidth: 84, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
    spotText:   { fontSize: 13, fontWeight: '600', color: c.text },
    keepBtn:    { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },

    chipWrap:   { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip:       { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
    chipText:   { fontSize: 13, fontWeight: '600', color: c.textSub },

    stepRow:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepBtn:    { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    stepText:   { fontSize: 22, fontWeight: '500', color: c.text, lineHeight: 26 },
    stepInput:  { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 17, fontWeight: '600' },
    unitWarn:   { marginTop: 6 },
    hint:       { fontSize: 12, color: c.textMuted, textAlign: 'center', marginTop: -4 },
    footerBtn:  { paddingHorizontal: 16, paddingVertical: 13, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },

    modalTitle:     { fontSize: 18, fontWeight: '700', color: c.text, fontFamily: 'Fraunces_600SemiBold', marginBottom: 14 },
    inputLabel:     { fontSize: 12, fontWeight: '600', color: c.textSub, marginBottom: 6 },
    input:          { backgroundColor: c.inputBg, borderWidth: 1, borderColor: c.inputBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: c.inputText },
    inputError:     { borderColor: '#E0574A' },
    fieldError:     { fontSize: 11, color: c.dangerText, marginTop: 4 },

    fieldNudge:     { fontSize: 11, color: c.amberText, marginTop: 4 },
    addConfirmBtn:  { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 18 },
    addConfirmText: { color: '#fff', fontWeight: '700', fontSize: 15 },

    sheetHeader:  { minHeight: 20, marginTop: -6, marginBottom: 2 },
    sheetBack:    { fontSize: 15, fontWeight: '600', color: c.textSub },
    sheetSub:     { fontSize: 13, color: c.textSub, textAlign: 'center', lineHeight: 19, marginTop: -6, marginBottom: 14, paddingHorizontal: 12 },
    shareOption:  { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 16 },
    textPreview:     { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
    textPreviewText: { fontSize: 15, lineHeight: 26, fontWeight: '500' },

    // Share card (always dark green so it looks the same wherever it's sent)
    shareCard:          { backgroundColor: '#0F7855', borderRadius: 22, padding: 22, overflow: 'hidden' },
    cardBrand:          { fontSize: 20, fontWeight: '800', color: 'white', fontFamily: 'Fraunces_600SemiBold' },
    cardDate:           { fontSize: 12, fontWeight: '600', color: 'white' },
    cardTitle:          { fontSize: 22, fontWeight: '800', color: 'white', fontFamily: 'Fraunces_600SemiBold' },
    cardSub:            { fontSize: 12, color: 'white', marginTop: 2, marginBottom: 14 },
    cardItemsContainer: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 14, overflow: 'hidden' },
    cardItemRow:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
    cardItemRowBorder:  { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.15)' },
    cardCheckbox:       { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)' },
    cardItemName:       { fontSize: 14, color: 'white', fontWeight: '500', flex: 1 },
    cardItemQty:        { fontSize: 12, color: 'white', fontWeight: '400' },
    cardOverflow:       { fontSize: 12, color: 'white', paddingLeft: 28 },
  });
}
