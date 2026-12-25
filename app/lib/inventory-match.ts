// Links the shopping list to the food already at home: "You have 32 oz · 4 days left",
// and the best guess for where something goes when it's put away.
import { aisleFor } from './shopping-helpers';
import { splitBrand } from './brands';
import { getFoodCategory, getIcon } from './food-category';
import { dateInDays, daysFromToday, friendlyDate, suggestLocation, suggestShelfLifeDays, type Location } from './add-helpers';
import { newItemId, type SyncItem } from './sync';
import { draftToSyncItem } from './draft-items';
import type { ShoppingItem } from './shopping-list';

// Words that don't change what the food is
const NEUTRAL = new Set(['organic', 'natural', 'fresh', 'large', 'medium', 'small', 'jumbo', 'ripe', 'raw', 'boneless', 'skinless', 'of', 'the', 'a', 'an']);
// Words that pick a version of it: "milk" can match "whole milk", but "whole milk" isn't "skim milk"
const VERSION = new Set(['whole', 'skim', 'nonfat', 'lowfat', 'salted', 'unsalted', 'plain']);

function singular(w: string): string {
  if (w.length < 4 || /(ss|us|is)$/.test(w)) return w;
  if (/ies$/.test(w)) return w.length > 5 ? w.slice(0, -3) + 'y' : w.slice(0, -1);
  if (/ie$/.test(w)) return w.length > 4 ? w.slice(0, -2) + 'y' : w; // cookie, cookies
  if (/(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  return w.replace(/s$/, '');
}

function describe(name: string): { food: string; version: string } {
  const words = name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9%&\s-]/g, '')
    .split(/[\s-]+/).filter(Boolean).map(singular).filter(w => !NEUTRAL.has(w));
  return {
    food: words.filter(w => !VERSION.has(w)).sort().join(' '),
    version: words.filter(w => VERSION.has(w)).sort().join(' '),
  };
}

/** Only true when every word that matters is the same, so "butter" never matches
 *  "peanut butter" and "chicken" never matches "chicken broth". */
export function sameFood(a: string, b: string): boolean {
  const fits = (x: string, y: string) => {
    const p = describe(x), q = describe(y);
    return !!p.food && p.food === q.food && (!p.version || !q.version || p.version === q.version);
  };
  return fits(a, b) || fits(a, splitBrand(b).product) || fits(splitBrand(a).product, splitBrand(b).product);
}

/** "You have 32 oz · 4 days left", or null when nothing at home is clearly the same food. */
export function haveNote(name: string, inventory: SyncItem[]): string | null {
  const matches = inventory.filter(i => sameFood(name, i.baseName || i.name));
  if (matches.length === 0) return null;
  const left = (i: SyncItem) => (i.expiryDate ? daysFromToday(i.expiryDate) : null);
  const good = matches.filter(i => (left(i) ?? 0) >= 0);
  const use = (good.length ? good : matches).sort((a, b) => (left(a) ?? 9999) - (left(b) ?? 9999));
  const first = use[0];
  const unit = (first.unit || '').trim();
  const total = use.filter(i => (i.unit || '').trim() === unit).reduce((n, i) => n + (i.qtyNum || 1), 0);
  const amount = `${Math.round(total * 100) / 100}${unit && !/^(count|ct)$/i.test(unit) ? ` ${unit}` : ''}`;
  const d = left(first);
  const time = d == null ? '' : d < 0 ? 'past its date' : d === 0 ? 'use today' : d === 1 ? '1 day left'
    : d <= 30 ? `${d} days left` : `good until ${friendlyDate(first.expiryDate)}`;
  return `You have ${amount}${time ? ` · ${time}` : ''}`;
}

const NOT_FOOD = /\b(paper (towels?|plates?|cups?|bags?)|toilet paper|tissues?|napkins?|(trash|garbage|storage|freezer|sandwich|ziploc|zip-?top) bags?|ziplocs?|(aluminum |tin )?foil|(plastic|cling) wrap|parchment( paper)?|wax paper|coffee filters?|soap|detergent|dryer sheets|fabric softener|dishwasher (pods?|tabs?|tablets?)|laundry( \w+)?|bleach|cleaner|disinfectant|(baby |cleaning |disinfecting )?wipes|sponges?(?! cake)|shampoo|conditioner|body wash|lotion|deodorant|toothpaste|toothbrush(es)?|mouthwash|floss|razors?|sunscreen|tampons?|diapers?|batter(y|ies)|light ?bulbs?|candles?|(cat )?litter|(dog|cat|pet|puppy|kitten|bird) (food|treats?)|band-?aids?|ibuprofen|tylenol|advil|charcoal)\b/i;

export function isFood(name: string): boolean {
  return !NOT_FOOD.test(name);
}

export function guessLocation(name: string): Location {
  const category = getFoodCategory(name);
  const spot = suggestLocation(name, category);
  if (spot !== 'fridge') return spot;
  // Shelf foods start in the pantry; they only move to the fridge once opened
  const aisle = aisleFor(name);
  const shelfDrink = aisle === 'Drinks' && !/\b(juice|lemonade|kombucha|cold brew|smoothie|fresh)\b/i.test(name);
  const shelfSauce = category === 'Condiments & Sauces' && ['Pantry', 'Other', 'Produce'].includes(aisle)
    && !/\b(guacamole|pesto|hummus|tzatziki|fresh)\b/i.test(name);
  if (shelfDrink || shelfSauce || aisle === 'Pantry' || aisle === 'Snacks') return 'pantry';
  return spot;
}

/** Estimated "good until" date for a food just bought, YYYY-MM-DD. */
export function guessDate(name: string, location: Location): string {
  return dateInDays(suggestShelfLifeDays(name, getFoodCategory(name), location));
}

export function toInventoryItem(item: ShoppingItem, location: Location, expiryDate: string): SyncItem {
  const [a, b] = (item.quantity ?? '').split('/').map(parseFloat);
  const amount = b > 0 ? a / b : a;
  const qtyNum = amount > 0 ? Math.round(amount * 100) / 100 : 1;
  const unit = item.unit?.trim() || 'count';
  return draftToSyncItem({
    id: item.id, source: 'receipt', name: item.name, baseName: item.name, icon: getIcon(item.name),
    qtyNum, unit, category: location, foodCategory: getFoodCategory(item.name), expiryDate,
    protein: 0, carbs: 0, fat: 0, cal: 0, servingSize: '',
  } as Parameters<typeof draftToSyncItem>[0], { id: newItemId(), qty: `${qtyNum} ${unit}` });
}
