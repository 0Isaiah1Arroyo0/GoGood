// Smart defaults for the Add item sheet: where food is usually kept, what unit it
// comes in, and about how long it lasts there. These are conservative, general
// guidelines (USDA-style) used to pre-fill the form; the person can always change them.

export type Location = 'fridge' | 'freezer' | 'pantry';

const has = (name: string, re: RegExp) => re.test(name.toLowerCase());

// ── Where it's kept ─────────────────────────────────────────────────────────

const PANTRY_CATEGORIES = new Set([
  'Canned & Jarred', 'Bread & Grains', 'Baking', 'Syrups & Sweeteners', 'Coffee & Tea',
  'Snacks & Sweets', 'Nuts & Seeds', 'Legumes & Beans', 'Supplements',
]);

export function suggestLocation(name: string, foodCategory: string): Location {
  if (has(name, /\b(frozen|ice cream|popsicles?|ice pops?|gelato|sorbet)\b/) || foodCategory === 'Frozen Foods') return 'freezer';
  if (has(name, /\b(tortillas?|bagels?|bread|buns?|rolls?|potato(es)?|onions?|garlic|shallots?|bananas?|avocados?|tomato(es)?|sweet potato(es)?|squash|oil|vinegar|honey|soy sauce|hot sauce|peanut butter)\b/)) return 'pantry';
  if (foodCategory === 'Herbs & Spices') {
    return has(name, /\b(fresh|basil|cilantro|parsley|dill|mint|chives|rosemary sprigs?|thyme sprigs?)\b/) && !has(name, /\b(dried|ground)\b/) ? 'fridge' : 'pantry';
  }
  if (PANTRY_CATEGORIES.has(foodCategory)) {
    // Cooked or fresh versions still belong in the fridge
    if (has(name, /\b(cooked|fresh|hummus|tofu|tempeh)\b/)) return 'fridge';
    return 'pantry';
  }
  return 'fridge';
}

// ── What it comes in ────────────────────────────────────────────────────────

export function suggestUnit(name: string, foodCategory: string): string {
  if (has(name, /\beggs?\b/)) return 'dozen';
  if (has(name, /\b(milk|half and half|half & half)\b/) && !has(name, /\b(oat|almond|soy|coconut|condensed|evaporated|powdered)\b/)) return 'gal';
  if (has(name, /\b(juice|soda|water|kombucha|wine|beer|oil|vinegar|ketchup|mustard|dressing|syrup|sauce)\b/) && !has(name, /\b(pasta sauce|tomato sauce)\b/)) return 'bottles';
  if (has(name, /\b(pasta sauce|tomato sauce|salsa|pickles?|jam|jelly|peanut butter|mayo(nnaise)?|olives)\b/)) return 'jars';
  if (has(name, /\b(cilantro|parsley|basil|dill|mint|kale|green onions?|scallions?|asparagus|bananas)\b/)) return 'bunches';
  if (has(name, /\b(cereal|pasta|spaghetti|penne|crackers|rice|oats|mac and cheese)\b/)) return 'boxes';
  if (has(name, /\b(chips|pretzels|popcorn|frozen (peas|corn|vegetables|veggies|berries|fruit)|shredded cheese|spinach|lettuce|salad|carrots)\b/)) return 'bags';
  if (has(name, /\b(yogurt|cream cheese|sour cream|cottage cheese|ice cream|butter)\b/)) return 'count';
  if (has(name, /\b(cheese|cheddar|mozzarella|parmesan|gouda|swiss|feta|brie|provolone)\b/)) return 'oz';
  if (has(name, /\b(strawberries|blueberries|raspberries|blackberries|grapes|cherries)\b/)) return 'oz';
  switch (foodCategory) {
    case 'Meat': case 'Poultry': case 'Fish & Seafood': return 'lbs';
    case 'Canned & Jarred': case 'Legumes & Beans': return 'cans';
    case 'Drinks': return 'bottles';
    case 'Snacks & Sweets': return 'bags';
    case 'Cheese': return 'oz';
    default: return 'count';
  }
}

// ── How long it lasts ───────────────────────────────────────────────────────

// Name-specific rules first (most specific wins), then category defaults.
const NAME_DAYS: { re: RegExp; fridge?: number; freezer?: number; pantry?: number }[] = [
  { re: /\bground (beef|turkey|pork|chicken|lamb|meat)\b|\bburger\b/, fridge: 2, freezer: 120 },
  { re: /\b(chicken|turkey|duck)\b/, fridge: 2, freezer: 270 },
  { re: /\b(salmon|tuna steak|cod|tilapia|shrimp|fish|scallops|crab)\b/, fridge: 2, freezer: 90 },
  { re: /\b(bacon|hot dogs?|deli|lunch ?meat|ham)\b/, fridge: 7, freezer: 60 },
  { re: /\b(steak|ribeye|sirloin|pork chops?|roast|lamb)\b/, fridge: 4, freezer: 180 },
  { re: /\beggs?\b/, fridge: 28 },
  { re: /\bmilk\b/, fridge: 7, freezer: 90 },
  { re: /\b(yogurt|sour cream|cottage cheese)\b/, fridge: 14 },
  { re: /\b(parmesan|cheddar|gouda|swiss|pecorino|hard cheese)\b/, fridge: 30, freezer: 180 },
  { re: /\b(mozzarella|brie|feta|ricotta|goat cheese|cream cheese)\b/, fridge: 10 },
  { re: /\bbutter\b/, fridge: 60, freezer: 270 },
  { re: /\b(berries|strawberries|raspberries|blueberries|blackberries)\b/, fridge: 4, freezer: 240 },
  { re: /\b(lettuce|spinach|arugula|salad|greens|herbs|cilantro|parsley|basil)\b/, fridge: 5 },
  { re: /\b(bananas?)\b/, pantry: 5, fridge: 7 },
  { re: /\b(avocados?)\b/, pantry: 4, fridge: 7 },
  { re: /\b(apples?|carrots?|cabbage|celery)\b/, fridge: 21, pantry: 7 },
  { re: /\b(potato(es)?|onions?|garlic|sweet potato(es)?|squash)\b/, pantry: 30, fridge: 30 },
  { re: /\b(bread|bagels?|buns?|rolls?|tortillas?)\b/, pantry: 5, fridge: 10, freezer: 90 },
  { re: /\b(rice|pasta|spaghetti|oats|flour|sugar|cereal|quinoa|lentils|dried beans)\b/, pantry: 365 },
  { re: /\b(leftovers?|cooked)\b/, fridge: 4, freezer: 90 },
];

const CATEGORY_DAYS: Record<string, Partial<Record<Location, number>>> = {
  'Meat':                { fridge: 3,   freezer: 180, pantry: 1 },
  'Poultry':             { fridge: 2,   freezer: 270, pantry: 1 },
  'Fish & Seafood':      { fridge: 2,   freezer: 90,  pantry: 1 },
  'Dairy':               { fridge: 10,  freezer: 90 },
  'Eggs':                { fridge: 28 },
  'Vegetables':          { fridge: 7,   freezer: 240, pantry: 5 },
  'Fruit':               { fridge: 7,   freezer: 240, pantry: 5 },
  'Legumes & Beans':     { fridge: 4,   freezer: 180, pantry: 365 },
  'Nuts & Seeds':        { fridge: 180, freezer: 365, pantry: 120 },
  'Bread & Grains':      { fridge: 10,  freezer: 90,  pantry: 180 },
  'Canned & Jarred':     { fridge: 7,   pantry: 730 },
  'Baking':              { pantry: 365 },
  'Condiments & Sauces': { fridge: 60,  pantry: 365 },
  'Syrups & Sweeteners': { pantry: 365 },
  'Drinks':              { fridge: 10,  pantry: 180 },
  'Coffee & Tea':        { pantry: 365 },
  'Snacks & Sweets':     { pantry: 60 },
  'Frozen Foods':        { freezer: 180, fridge: 3 },
  'Prepared & Deli':     { fridge: 4,   freezer: 60 },
  'Supplements':         { pantry: 365 },
  'Herbs & Spices':      { fridge: 7,   pantry: 730 },
  'Leftovers':           { fridge: 4,   freezer: 90 },
};

const DEFAULT_DAYS: Record<Location, number> = { fridge: 7, freezer: 90, pantry: 60 };

export function suggestShelfLifeDays(name: string, foodCategory: string, location: Location): number {
  const lower = name.toLowerCase();
  if (!/\b(frozen)\b/.test(lower) || location === 'freezer') {
    for (const rule of NAME_DAYS) {
      if (rule.re.test(lower) && rule[location] != null) return rule[location]!;
    }
  }
  return CATEGORY_DAYS[foodCategory]?.[location] ?? DEFAULT_DAYS[location];
}

// ── Dates ───────────────────────────────────────────────────────────────────

/** Local calendar date as YYYY-MM-DD (the format items are stored in). */
export function toISODate(d: Date): string {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return `${y}-${m < 10 ? '0' : ''}${m}-${day < 10 ? '0' : ''}${day}`;
}

export function fromISODate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((s || '').trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isNaN(d.getTime()) ? null : d;
}

export function dateInDays(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysFromToday(iso: string): number | null {
  const d = fromISODate(iso);
  if (!d) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

/** "Sat, Nov 29" (adds the year when it isn't this year). */
export function friendlyDate(iso: string): string {
  const d = fromISODate(iso);
  if (!d) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** "today", "tomorrow", "in 5 days", "in 3 weeks", "in 6 months", "2 days ago". */
export function relativeDays(iso: string): string {
  const n = daysFromToday(iso);
  if (n == null) return '';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n < 0) return `${-n} days ago`;
  if (n < 14) return `in ${n} days`;
  if (n < 60) return `in ${Math.round(n / 7)} weeks`;
  if (n < 365) return `in ${Math.round(n / 30)} months`;
  const y = Math.round(n / 365);
  return `in ${y} year${y === 1 ? '' : 's'}`;
}

/** Quick-pick chips that make sense for where the food is kept. */
export function quickExpiryChoices(location: Location): { label: string; days: number }[] {
  if (location === 'freezer') return [
    { label: '1 month', days: 30 }, { label: '3 months', days: 90 }, { label: '6 months', days: 180 }, { label: '1 year', days: 365 },
  ];
  if (location === 'pantry') return [
    { label: '1 week', days: 7 }, { label: '1 month', days: 30 }, { label: '6 months', days: 180 }, { label: '1 year', days: 365 },
  ];
  return [
    { label: '3 days', days: 3 }, { label: '1 week', days: 7 }, { label: '2 weeks', days: 14 }, { label: '1 month', days: 30 },
  ];
}
