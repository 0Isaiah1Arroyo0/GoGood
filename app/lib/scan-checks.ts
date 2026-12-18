// "Worth a double-check": quick sanity checks on items read from a photo or a
// receipt, so odd results (like "Rotisserie Chicken Bread") get a second look
// before they're added. These only flag; they never change anything.

export type CheckItem = { id: string; name: string; qtyNum: number; unit?: string | null; category: string };

const MEAT    = /\b(chicken|beef|pork|turkey|ham|steak|sausages?|bacon|salmon|shrimp|tuna|fish|lamb|meatballs?)\b/i;
const BAKERY  = /\b(bread|bagels?|buns?|rolls|tortillas?|muffins?|cakes?|cookies?|cereal|croissants?|donuts?|pastr(y|ies))\b/i;
const NOT_FOOD = /\b(soap|detergent|bleach|cleaner|paper towels?|toilet paper|tissues?|shampoo|conditioner|toothpaste|batter(y|ies)|trash bags?|foil|plastic wrap|sponges?|wipes|diapers?|vitamins?|medicine|pills?)\b/i;
const RAW_FRIDGE = /\b(raw|fresh)?\s*(chicken|beef|pork|turkey|steak|ground (beef|turkey|pork)|salmon|shrimp|fish|milk|yogurt|cream cheese|sour cream|eggs)\b/i;
const FROZEN  = /\b(frozen|ice cream|popsicles?|gelato|sorbet)\b/i;
const SHELF_STABLE = /\b(canned|can of|dried|jerky|shelf.?stable|uht|powdered|evaporated|condensed)\b/i;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** One short, friendly reason this item may be wrong, or null if it looks fine. */
export function doubleCheckReason(item: CheckItem, all: CheckItem[]): string | null {
  const name = (item.name || '').trim();
  const n = norm(name);
  if (!n) return 'No name was read';

  if (NOT_FOOD.test(name)) return "This doesn't look like food";

  // Words from two different foods in one name, often two labels read as one
  if (MEAT.test(name) && BAKERY.test(name) && !/\b(seasoned|flavou?red|style|stuffing|crumbs|breaded|sandwich|pizza|pot ?pie|wrap)\b/i.test(name)) {
    return 'The name mixes two foods. The label may have been misread';
  }

  // Shortened receipt words like "GV CHKN BRST"
  const codes = name.split(/\s+/).filter(w => /^[A-Z]{3,}$/.test(w) && !/[AEIOU]/.test(w.slice(1)));
  if (codes.length >= 1 && name === name.toUpperCase()) return 'Looks like a shortened receipt name';

  if (name.length > 60) return 'Long name. Make sure it reads right';

  const unit = (item.unit || '').toLowerCase();
  if (item.qtyNum >= 12 && (!unit || unit === 'count' || unit === 'ct') && !/\beggs?\b/i.test(name)) return `That's ${item.qtyNum} of them. Check the amount`;
  if (item.qtyNum > 20 && /^(lb|lbs|pound|pounds)$/.test(unit)) return 'Check the amount';

  if (FROZEN.test(name) && item.category !== 'freezer') return 'Usually kept in the freezer';
  if (RAW_FRIDGE.test(name) && item.category === 'pantry' && !SHELF_STABLE.test(name)) return 'Usually kept in the fridge';

  // The same thing listed twice
  const twin = all.find(o => o.id !== item.id && norm(o.name) === n);
  if (twin) return 'Listed twice. Remove one if it’s the same item';

  return null;
}
