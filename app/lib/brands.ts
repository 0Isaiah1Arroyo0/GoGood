// Splits a leading brand off a food item name for display only.
// "Great Value Sliced Colby Jack Cheese" -> { brand: "Great Value", product: "Sliced Colby Jack Cheese" }
// The stored name is never changed; unknown brands are left as-is.

const BRANDS = [
  // Store brands
  'Great Value', 'Equate', 'Marketside', 'Freshness Guaranteed', 'Sam\'s Choice', 'Member\'s Mark',
  'Kirkland Signature', 'Kirkland', 'Good & Gather', 'Market Pantry', 'Favorite Day',
  'Trader Joe\'s', 'Whole Foods Market', '365 by Whole Foods Market', '365',
  'Kroger', 'Simple Truth Organic', 'Simple Truth', 'Private Selection',
  'Signature Select', 'Signature Farms', 'O Organics', 'Lucerne', 'Open Nature',
  'H-E-B', 'HEB', 'Hill Country Fare', 'Central Market', 'Publix', 'GreenWise',
  'Wegmans', 'Food Lion', 'Hannaford', 'Stop & Shop', 'Meijer', 'Hy-Vee',
  'Aldi', 'Happy Farms', 'Friendly Farms', 'Simply Nature', 'Clancy\'s', 'Millville',
  'Food Club', 'Best Choice', 'Clover Valley', 'Essential Everyday', 'Wellsley Farms',
  'Archer Farms', 'Up & Up', 'Nature\'s Promise', 'Fresh & Easy', 'Kroger Brand',
  // Dairy & eggs
  'Sargento', 'Kraft', 'Philadelphia', 'Tillamook', 'Cabot', 'Land O Lakes', 'Land O\'Lakes',
  'Horizon Organic', 'Horizon', 'Organic Valley', 'Fairlife', 'Lactaid', 'Silk', 'Chobani',
  'Yoplait', 'Dannon', 'Oikos', 'Fage', 'Siggi\'s', 'Breakstone\'s', 'Kerrygold',
  'Babybel', 'Laughing Cow', 'Boursin', 'BelGioioso', 'Galbani', 'Polly-O', 'Borden',
  'Vital Farms', 'Pete and Gerry\'s', 'Eggland\'s Best', 'Happy Egg', 'Daisy Brand',
  'Coffee mate', 'Coffee-mate', 'International Delight', 'Reddi-wip', 'Cool Whip',
  // Meat, deli, frozen
  'Oscar Mayer', 'Hillshire Farm', 'Boar\'s Head', 'Applegate', 'Tyson', 'Perdue',
  'Foster Farms', 'Johnsonville', 'Ball Park', 'Hormel', 'Smithfield', 'Jimmy Dean',
  'Bob Evans', 'Butterball', 'Jennie-O', 'Hebrew National', 'Nathan\'s', 'Bar-S',
  'Stouffer\'s', 'Lean Cuisine', 'Healthy Choice', 'Marie Callender\'s', 'Banquet',
  'Hot Pockets', 'DiGiorno', 'Totino\'s', 'Red Baron', 'Birds Eye', 'Green Giant', 'Ore-Ida',
  'Eggo', 'Ben & Jerry\'s', 'Häagen-Dazs', 'Haagen-Dazs', 'Blue Bell', 'Breyers', 'Talenti',
  // Pantry & snacks
  'Kellogg\'s', 'General Mills', 'Quaker', 'Nature Valley', 'Clif',
  'Nabisco', 'Ritz', 'Oreo', 'Pepperidge Farm', 'Goldfish', 'Lay\'s', 'Doritos', 'Cheetos',
  'Tostitos', 'Frito-Lay', 'Pringles', 'Cheez-It', 'Wheat Thins', 'Triscuit', 'Annie\'s',
  'Campbell\'s', 'Progresso', 'Heinz', 'Hunt\'s', 'Del Monte', 'Dole', 'Libby\'s',
  'Bush\'s Best', 'Bush\'s', 'Goya', 'Old El Paso', 'Barilla', 'Ragu', 'Prego', 'Rao\'s',
  'Bertolli', 'Hellmann\'s', 'Best Foods', 'French\'s', 'Grey Poupon', 'Hidden Valley',
  'Kikkoman', 'Frank\'s RedHot', 'Tabasco', 'Smucker\'s', 'Jif', 'Skippy',
  'Peter Pan', 'Nutella', 'Welch\'s', 'Ocean Spray', 'Tropicana', 'Minute Maid',
  'Gatorade', 'Coca-Cola', 'Pepsi', 'Sprite', 'LaCroix', 'Bubly', 'Starbucks', 'Folgers',
  'Maxwell House', 'Dunkin\'', 'Dunkin', 'Lipton', 'Bigelow', 'Celestial Seasonings',
  'King Arthur', 'Gold Medal', 'Pillsbury', 'Betty Crocker', 'Duncan Hines', 'Domino',
  'C&H', 'McCormick', 'Morton', 'Uncle Ben\'s', 'Ben\'s Original', 'Mahatma',
  'Nature\'s Own', 'Dave\'s Killer Bread', 'Sara Lee', 'Wonder', 'Thomas\'',
  'Guerrero', 'Bimbo', 'Entenmann\'s', 'Little Debbie', 'Hostess',
  'Bob\'s Red Mill', 'Kodiak', 'Krusteaz', 'Aunt Jemima', 'Pearl Milling Company',
  'Mrs. Butterworth\'s', 'Log Cabin', 'Hershey\'s', 'M&M\'s', 'Reese\'s', 'Ghirardelli',
  'Planters', 'Blue Diamond', 'Sun-Maid', 'Mott\'s', 'GoGo squeeZ',
  'Boboli', 'Kraft Heinz', 'Velveeta', 'Jell-O', 'Snack Pack', 'Del Monte Fresh',
  'Earthbound Farm', 'Taylor Farms', 'Fresh Express', 'Dole Fresh', 'Driscoll\'s',
  'Cuties', 'Halos', 'Chiquita', 'Bolthouse Farms', 'Sabra', 'Wholly Guacamole',
];

// Longest first so "Kirkland Signature" wins over "Kirkland".
const SORTED = [...new Set(BRANDS)].sort((a, b) => b.length - a.length);

const norm = (s: string) => s.toLowerCase().replace(/[’`]/g, "'");

export function splitBrand(name: string): { brand: string | null; product: string } {
  const full = (name ?? '').trim();
  const lower = norm(full);
  for (const brand of SORTED) {
    const b = norm(brand);
    if (!lower.startsWith(b)) continue;
    const next = full.charAt(b.length);
    if (next && !/[\s\-–—:,®™]/.test(next)) continue; // whole-word match only
    const product = full.slice(b.length).replace(/^[\s\-–—:,®™]+/, '').trim();
    if (product.length < 3) return { brand: null, product: full }; // e.g. just "Oreo"
    return { brand: full.slice(0, b.length).replace(/[®™]/g, '').trim(), product };
  }
  return { brand: null, product: full };
}
