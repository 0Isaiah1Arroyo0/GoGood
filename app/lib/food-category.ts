// Guesses the icon and food category from an item's name. Used by the inventory and
// by the shopping list when groceries are put away.

const FOOD_ICONS: Record<string, string> = {
  'ribeye': '🥩', 'rib eye': '🥩', 'steak': '🥩', 'beef': '🥩', 'brisket': '🥩',
  'ground beef': '🥩', 'hamburger': '🥩', 'burger': '🥩', 'veal': '🥩',
  'lamb': '🥩', 'venison': '🥩', 'bison': '🥩', 'meatball': '🥩',
  'pork': '🥓', 'bacon': '🥓', 'ham': '🥓', 'prosciutto': '🥓', 'sausage': '🌭',
  'hot dog': '🌭', 'chorizo': '🌭', 'salami': '🥓', 'pepperoni': '🍕',
  'chicken': '🍗', 'turkey': '🦃', 'duck': '🍗',
  'salmon': '🐟', 'tuna': '🐟', 'fish': '🐟', 'tilapia': '🐟', 'cod': '🐟',
  'halibut': '🐟', 'trout': '🐟', 'bass': '🐟', 'snapper': '🐟',
  'shrimp': '🦐', 'prawn': '🦐', 'lobster': '🦞', 'crab': '🦀',
  'scallop': '🐚', 'oyster': '🦪', 'clam': '🦪', 'mussel': '🦪',
  'squid': '🦑', 'octopus': '🐙',
  'egg': '🥚', 'eggs': '🥚',
  'milk': '🥛', 'oat milk': '🥛', 'almond milk': '🥛', 'soy milk': '🥛',
  'cream': '🥛', 'heavy cream': '🥛', 'half and half': '🥛', 'sour cream': '🥛',
  'cheese': '🧀', 'cheddar': '🧀', 'mozzarella': '🧀', 'parmesan': '🧀',
  'brie': '🧀', 'gouda': '🧀', 'feta': '🧀', 'ricotta': '🧀', 'cream cheese': '🧀',
  'butter': '🧈', 'ghee': '🧈', 'margarine': '🧈',
  'yogurt': '🥛', 'greek yogurt': '🥛', 'kefir': '🥛',
  'broccoli': '🥦', 'cauliflower': '🥦', 'brussels': '🥦',
  'spinach': '🥬', 'lettuce': '🥬', 'kale': '🥬', 'arugula': '🥬', 'cabbage': '🥬',
  'bok choy': '🥬', 'collard': '🥬', 'chard': '🥬',
  'carrot': '🥕', 'parsnip': '🥕',
  'tomato': '🍅', 'cherry tomato': '🍅',
  'onion': '🧅', 'shallot': '🧅', 'leek': '🧅',
  'garlic': '🧄',
  'sweet potato': '🍠', 'yam': '🍠', 'potato': '🥔',
  'bell pepper': '🫑', 'pepper': '🫑', 'jalapeño': '🌶️', 'chili': '🌶️',
  'corn': '🌽', 'cucumber': '🥒', 'zucchini': '🥒', 'squash': '🥒',
  'eggplant': '🍆', 'asparagus': '🌿', 'celery': '🌿', 'fennel': '🌿',
  'mushroom': '🍄', 'beet': '🥕', 'radish': '🥕', 'artichoke': '🌿',
  'avocado': '🥑', 'pea': '🫛', 'edamame': '🫛', 'green bean': '🫛',
  'apple': '🍎', 'red apple': '🍎', 'green apple': '🍏',
  'banana': '🍌', 'orange': '🍊', 'lemon': '🍋', 'lime': '🍋',
  'strawberry': '🍓', 'blueberry': '🫐', 'raspberry': '🫐', 'blackberry': '🫐',
  'grape': '🍇', 'watermelon': '🍉', 'cantaloupe': '🍈', 'honeydew': '🍈',
  'peach': '🍑', 'plum': '🍑', 'nectarine': '🍑', 'apricot': '🍑',
  'mango': '🥭', 'pineapple': '🍍', 'kiwi': '🥝', 'cherry': '🍒', 'pear': '🍐',
  'grapefruit': '🍊', 'pomegranate': '🍎',
  'bread': '🍞', 'sourdough': '🍞', 'baguette': '🥖', 'bagel': '🥯',
  'tortilla': '🫓', 'pita': '🫓', 'naan': '🫓', 'flatbread': '🫓',
  'pasta': '🍝', 'spaghetti': '🍝', 'penne': '🍝', 'fettuccine': '🍝',
  'noodle': '🍜', 'ramen': '🍜', 'udon': '🍜',
  'rice': '🍚', 'brown rice': '🍚', 'quinoa': '🍚',
  'oat': '🥣', 'oatmeal': '🥣', 'cereal': '🥣', 'granola': '🥣',
  'flour': '🫙', 'cornmeal': '🫙',
  'ketchup': '🫙', 'mustard': '🫙', 'mayo': '🫙', 'mayonnaise': '🫙',
  'salsa': '🫙', 'hummus': '🫙', 'ranch': '🫙', 'dressing': '🫙',
  'olive oil': '🫒', 'olive': '🫒', 'vinegar': '🫙', 'soy sauce': '🫙',
  'juice': '🧃', 'orange juice': '🧃', 'coffee': '☕', 'tea': '🍵',
  'kombucha': '🧃', 'smoothie': '🧃', 'wine': '🍷', 'beer': '🍺',
  'chocolate': '🍫', 'cookie': '🍪', 'cake': '🎂', 'pie': '🥧',
  'ice cream': '🍦', 'frozen': '🧊',
  'tofu': '🫙', 'tempeh': '🫙',
  'almond': '🥜', 'peanut butter': '🥜', 'peanut': '🥜', 'cashew': '🥜',
  'walnut': '🥜', 'nut': '🥜',
  'honey': '🍯', 'syrup': '🍯', 'jam': '🫙', 'jelly': '🫙',
  'salt': '🧂',
  'default': '🥘',
};

const FOOD_CATEGORIES: Record<string, string> = {
  // Meat — longest-match first
  'ground beef': 'Meat', 'corned beef': 'Meat', 'short rib': 'Meat', 'rib eye': 'Meat',
  'hot dog': 'Meat', 'ribeye': 'Meat', 'steak': 'Meat', 'beef': 'Meat', 'brisket': 'Meat',
  'lamb chop': 'Meat', 'lamb': 'Meat', 'bison': 'Meat', 'veal': 'Meat',
  'meatball': 'Meat', 'meatloaf': 'Meat', 'pork chop': 'Meat', 'pork loin': 'Meat',
  'pork': 'Meat', 'bacon': 'Meat', 'ham': 'Meat', 'sausage': 'Meat',
  'prosciutto': 'Meat', 'chorizo': 'Meat', 'salami': 'Meat', 'pepperoni': 'Meat',
  'bratwurst': 'Meat', 'liverwurst': 'Meat', 'mortadella': 'Meat',
  'pastrami': 'Meat', 'bologna': 'Meat', 'venison': 'Meat', 'ribs': 'Meat',
  'tenderloin': 'Meat', 'sirloin': 'Meat', 'chuck': 'Meat', 'flank': 'Meat',
  'burger': 'Meat', 'hamburger': 'Meat', 'deli meat': 'Meat', 'lunch meat': 'Meat',
  'pancetta': 'Meat', 'guanciale': 'Meat', 'oxtail': 'Meat', 'bone broth': 'Meat',
  // Poultry
  'chicken breast': 'Poultry', 'chicken thigh': 'Poultry', 'chicken wing': 'Poultry',
  'chicken drumstick': 'Poultry', 'chicken tender': 'Poultry',
  'ground turkey': 'Poultry', 'turkey breast': 'Poultry', 'cornish hen': 'Poultry',
  'chicken': 'Poultry', 'turkey': 'Poultry', 'duck': 'Poultry',
  'quail': 'Poultry', 'goose': 'Poultry', 'pheasant': 'Poultry',
  // Fish & Seafood
  'smoked salmon': 'Fish & Seafood', 'canned tuna': 'Fish & Seafood', 'canned salmon': 'Fish & Seafood',
  'tuna can': 'Fish & Seafood', 'salmon can': 'Fish & Seafood', 'sardine can': 'Fish & Seafood',
  'tuna in water': 'Fish & Seafood', 'tuna in oil': 'Fish & Seafood',
  'salmon': 'Fish & Seafood', 'tuna': 'Fish & Seafood', 'tilapia': 'Fish & Seafood',
  'cod': 'Fish & Seafood', 'halibut': 'Fish & Seafood', 'trout': 'Fish & Seafood',
  'snapper': 'Fish & Seafood', 'swordfish': 'Fish & Seafood', 'catfish': 'Fish & Seafood',
  'herring': 'Fish & Seafood', 'sardine': 'Fish & Seafood', 'anchovy': 'Fish & Seafood',
  'mahi': 'Fish & Seafood', 'bass': 'Fish & Seafood', 'fish': 'Fish & Seafood',
  'shrimp': 'Fish & Seafood', 'prawn': 'Fish & Seafood', 'lobster': 'Fish & Seafood',
  'crab': 'Fish & Seafood', 'scallop': 'Fish & Seafood', 'oyster': 'Fish & Seafood',
  'clam': 'Fish & Seafood', 'mussel': 'Fish & Seafood', 'squid': 'Fish & Seafood',
  'octopus': 'Fish & Seafood', 'crawfish': 'Fish & Seafood', 'pollock': 'Fish & Seafood',
  'mackerel': 'Fish & Seafood', 'flounder': 'Fish & Seafood',
  // Dairy
  'cottage cheese': 'Dairy', 'cream cheese': 'Dairy', 'string cheese': 'Snacks & Sweets',
  'greek yogurt': 'Dairy', 'oat milk': 'Dairy', 'almond milk': 'Dairy',
  'soy milk': 'Dairy', 'coconut milk': 'Dairy', 'half and half': 'Dairy',
  'heavy cream': 'Dairy', 'sour cream': 'Dairy', 'whipping cream': 'Dairy',
  'whipped cream': 'Dairy', 'lactose free milk': 'Dairy',
  'milk': 'Dairy', 'cheese': 'Dairy', 'butter': 'Dairy',
  'yogurt': 'Dairy', 'cream': 'Dairy',
  'cheddar': 'Dairy', 'mozzarella': 'Dairy', 'brie': 'Dairy',
  'gouda': 'Dairy', 'feta': 'Dairy', 'ricotta': 'Dairy',
  'provolone': 'Dairy', 'gruyere': 'Dairy', 'parmesan': 'Dairy',
  'swiss cheese': 'Dairy', 'american cheese': 'Dairy',
  'bocconcini': 'Dairy', 'quark': 'Dairy', 'buttermilk': 'Dairy',
  'kefir': 'Dairy', 'ghee': 'Dairy', 'margarine': 'Dairy',
  // Eggs
  'egg': 'Eggs', 'eggs': 'Eggs', 'large egg': 'Eggs', 'free range egg': 'Eggs',
  'cage free egg': 'Eggs', 'pasture raised egg': 'Eggs', 'organic egg': 'Eggs',
  'hard boiled egg': 'Eggs', 'liquid egg': 'Eggs', 'egg white': 'Eggs',
  'egg yolk': 'Eggs', 'whole egg': 'Eggs', 'dozen eggs': 'Eggs',
  // Vegetables
  'cherry tomato': 'Vegetables', 'sweet potato': 'Vegetables', 'sweet corn': 'Vegetables',
  'bell pepper': 'Vegetables', 'green bean': 'Vegetables', 'snap pea': 'Vegetables',
  'bok choy': 'Vegetables', 'brussels sprout': 'Vegetables', 'brussels': 'Vegetables',
  'broccoli': 'Vegetables', 'spinach': 'Vegetables', 'lettuce': 'Vegetables',
  'carrot': 'Vegetables', 'tomato': 'Vegetables', 'onion': 'Vegetables',
  'garlic': 'Vegetables', 'potato': 'Vegetables', 'corn': 'Vegetables',
  'cucumber': 'Vegetables', 'mushroom': 'Vegetables', 'avocado': 'Vegetables',
  'kale': 'Vegetables', 'zucchini': 'Vegetables', 'cauliflower': 'Vegetables',
  'cabbage': 'Vegetables', 'chard': 'Vegetables', 'collard': 'Vegetables',
  'arugula': 'Vegetables', 'celery': 'Vegetables',
  'artichoke': 'Vegetables', 'beet': 'Vegetables',
  'radish': 'Vegetables', 'turnip': 'Vegetables', 'parsnip': 'Vegetables',
  'leek': 'Vegetables', 'watercress': 'Vegetables', 'endive': 'Vegetables',
  'radicchio': 'Vegetables', 'jicama': 'Vegetables', 'kohlrabi': 'Vegetables',
  'asparagus': 'Vegetables', 'eggplant': 'Vegetables', 'squash': 'Vegetables',
  'yam': 'Vegetables', 'butternut': 'Vegetables', 'pumpkin': 'Vegetables',
  'jalapeño': 'Vegetables', 'jalapeno': 'Vegetables', 'poblano': 'Vegetables',
  'habanero': 'Vegetables', 'serrano': 'Vegetables', 'shallot': 'Vegetables',
  'pepper': 'Vegetables', 'okra': 'Vegetables', 'fennel': 'Vegetables',
  'microgreens': 'Vegetables', 'sprout': 'Vegetables',
  // Fruit
  'passion fruit': 'Fruit', 'dragon fruit': 'Fruit', 'star fruit': 'Fruit',
  'apple': 'Fruit', 'banana': 'Fruit', 'orange': 'Fruit', 'strawberry': 'Fruit', 'strawberries': 'Fruit',
  'blueberry': 'Fruit', 'blueberries': 'Fruit', 'grape': 'Fruit', 'mango': 'Fruit', 'peach': 'Fruit', 'peaches': 'Fruit',
  'watermelon': 'Fruit', 'cantaloupe': 'Fruit', 'honeydew': 'Fruit',
  'pear': 'Fruit', 'cherry': 'Fruit', 'cherries': 'Fruit', 'kiwi': 'Fruit', 'pomegranate': 'Fruit',
  'fig': 'Fruit', 'apricot': 'Fruit', 'apricots': 'Fruit', 'nectarine': 'Fruit', 'nectarines': 'Fruit', 'plum': 'Fruit', 'plums': 'Fruit',
  'guava': 'Fruit', 'papaya': 'Fruit', 'lychee': 'Fruit', 'coconut': 'Fruit',
  'lime': 'Fruit', 'lemon': 'Fruit', 'lemons': 'Fruit', 'limes': 'Fruit', 'grapefruit': 'Fruit', 'clementine': 'Fruit',
  'mandarin': 'Fruit', 'tangerine': 'Fruit', 'cranberry': 'Fruit', 'cranberries': 'Fruit',
  'blackberry': 'Fruit', 'blackberries': 'Fruit', 'raspberry': 'Fruit', 'raspberries': 'Fruit',
  'pineapple': 'Fruit', 'date': 'Fruit', 'raisin': 'Fruit', 'raisins': 'Fruit',
  'dried mango': 'Fruit', 'dried apricot': 'Fruit', 'dried cranberry': 'Fruit',
  // Legumes & Beans
  'black bean': 'Legumes & Beans', 'kidney bean': 'Legumes & Beans',
  'pinto bean': 'Legumes & Beans', 'navy bean': 'Legumes & Beans',
  'cannellini bean': 'Legumes & Beans', 'great northern bean': 'Legumes & Beans',
  'green lentil': 'Legumes & Beans', 'red lentil': 'Legumes & Beans',
  'chickpea': 'Legumes & Beans', 'garbanzo': 'Legumes & Beans',
  'bean': 'Legumes & Beans', 'lentil': 'Legumes & Beans',
  'edamame': 'Legumes & Beans', 'pea': 'Legumes & Beans',
  'tofu': 'Legumes & Beans', 'tempeh': 'Legumes & Beans', 'miso': 'Legumes & Beans',
  'hummus': 'Legumes & Beans', 'falafel': 'Legumes & Beans',
  'split pea': 'Legumes & Beans', 'black-eyed pea': 'Legumes & Beans',
  'soybean': 'Legumes & Beans', 'refried beans': 'Legumes & Beans',
  // Nuts & Seeds
  'almond butter': 'Nuts & Seeds', 'cashew butter': 'Nuts & Seeds',
  'sunflower seed': 'Nuts & Seeds', 'pumpkin seed': 'Nuts & Seeds',
  'chia seed': 'Nuts & Seeds', 'flax seed': 'Nuts & Seeds', 'hemp seed': 'Nuts & Seeds',
  'sesame seed': 'Nuts & Seeds', 'poppy seed': 'Nuts & Seeds',
  'peanut butter': 'Nuts & Seeds', 'almond': 'Nuts & Seeds', 'cashew': 'Nuts & Seeds',
  'walnut': 'Nuts & Seeds', 'pecan': 'Nuts & Seeds', 'pistachio': 'Nuts & Seeds',
  'macadamia': 'Nuts & Seeds', 'hazelnut': 'Nuts & Seeds', 'pine nut': 'Nuts & Seeds',
  'brazil nut': 'Nuts & Seeds', 'peanut': 'Nuts & Seeds', 'nut': 'Nuts & Seeds',
  'tahini': 'Nuts & Seeds', 'seed': 'Nuts & Seeds',
  // Bread & Grains
  'english muffin': 'Bread & Grains', 'whole wheat bread': 'Bread & Grains',
  'white bread': 'Bread & Grains', 'brown rice': 'Bread & Grains',
  'wild rice': 'Bread & Grains', 'jasmine rice': 'Bread & Grains',
  'bread': 'Bread & Grains', 'pasta': 'Bread & Grains', 'rice': 'Bread & Grains',
  'oat': 'Bread & Grains', 'oatmeal': 'Bread & Grains', 'cereal': 'Bread & Grains',
  'tortilla': 'Bread & Grains', 'sourdough': 'Bread & Grains', 'baguette': 'Bread & Grains',
  'bagel': 'Bread & Grains', 'pita': 'Bread & Grains', 'naan': 'Bread & Grains',
  'flatbread': 'Bread & Grains', 'wrap': 'Bread & Grains', 'brioche': 'Bread & Grains',
  'rye': 'Bread & Grains', 'pumpernickel': 'Bread & Grains',
  'spaghetti': 'Bread & Grains', 'fettuccine': 'Bread & Grains', 'penne': 'Bread & Grains',
  'rigatoni': 'Bread & Grains', 'linguine': 'Bread & Grains', 'orzo': 'Bread & Grains',
  'couscous': 'Bread & Grains', 'quinoa': 'Bread & Grains', 'barley': 'Bread & Grains',
  'farro': 'Bread & Grains', 'bulgur': 'Bread & Grains', 'granola': 'Bread & Grains',
  'noodle': 'Bread & Grains', 'ramen': 'Bread & Grains', 'udon': 'Bread & Grains',
  'soba': 'Bread & Grains', 'muffin': 'Bread & Grains', 'roll': 'Bread & Grains',
  'bun': 'Bread & Grains', 'croissant': 'Bread & Grains', 'crumpet': 'Bread & Grains',
  'waffle': 'Bread & Grains', 'pancake': 'Bread & Grains',
  // Canned & Jarred
  'canned tomato': 'Canned & Jarred', 'diced tomato': 'Canned & Jarred',
  'crushed tomato': 'Canned & Jarred', 'tomato paste': 'Canned & Jarred',
  'tomato sauce': 'Canned & Jarred', 'marinara': 'Canned & Jarred',
  'pasta sauce': 'Canned & Jarred', 'canned corn': 'Canned & Jarred',
  'canned pumpkin': 'Canned & Jarred', 'canned fruit': 'Canned & Jarred',
  'chicken broth': 'Canned & Jarred', 'beef broth': 'Canned & Jarred',
  'vegetable broth': 'Canned & Jarred', 'chicken stock': 'Canned & Jarred',
  'beef stock': 'Canned & Jarred', 'broth': 'Canned & Jarred', 'stock': 'Canned & Jarred',
  'soup': 'Canned & Jarred', 'condensed soup': 'Canned & Jarred',
  'coconut cream': 'Canned & Jarred',
  'pickle': 'Canned & Jarred', 'caper': 'Canned & Jarred', 'olive': 'Canned & Jarred',
  'jarred pepper': 'Canned & Jarred', 'artichoke heart': 'Canned & Jarred',
  'sun-dried tomato': 'Canned & Jarred', 'roasted red pepper': 'Canned & Jarred',
  'applesauce': 'Canned & Jarred', 'fruit cup': 'Canned & Jarred',
  // Baking
  'all purpose flour': 'Baking', 'bread flour': 'Baking', 'almond flour': 'Baking',
  'coconut flour': 'Baking', 'whole wheat flour': 'Baking',
  'brown sugar': 'Baking', 'powdered sugar': 'Baking', 'coconut sugar': 'Baking',
  'chocolate chip': 'Baking', 'cocoa powder': 'Baking', 'cacao': 'Baking',
  'baking powder': 'Baking', 'baking soda': 'Baking', 'active dry yeast': 'Baking',
  'instant yeast': 'Baking', 'yeast': 'Baking', 'cornstarch': 'Baking',
  'corn starch': 'Baking', 'vanilla extract': 'Baking', 'almond extract': 'Baking',
  'vanilla': 'Baking', 'cream of tartar': 'Baking', 'gelatin': 'Baking',
  'flour': 'Baking', 'cornmeal': 'Baking', 'sugar': 'Baking',
  'shortening': 'Baking', 'lard': 'Baking',
  // Condiments & Sauces
  'soy sauce': 'Condiments & Sauces', 'olive oil': 'Condiments & Sauces',
  'coconut oil': 'Condiments & Sauces', 'avocado oil': 'Condiments & Sauces',
  'sesame oil': 'Condiments & Sauces', 'canola oil': 'Condiments & Sauces',
  'vegetable oil': 'Condiments & Sauces', 'hot sauce': 'Condiments & Sauces',
  'fish sauce': 'Condiments & Sauces', 'oyster sauce': 'Condiments & Sauces',
  'ketchup': 'Condiments & Sauces', 'mustard': 'Condiments & Sauces',
  'dijon mustard': 'Condiments & Sauces', 'honey mustard': 'Condiments & Sauces',
  'mayo': 'Condiments & Sauces', 'mayonnaise': 'Condiments & Sauces',
  'salsa': 'Condiments & Sauces', 'dressing': 'Condiments & Sauces',
  'relish': 'Condiments & Sauces', 'teriyaki': 'Condiments & Sauces',
  'worcestershire': 'Condiments & Sauces', 'hoisin': 'Condiments & Sauces',
  'pesto': 'Condiments & Sauces', 'aioli': 'Condiments & Sauces',
  'guacamole': 'Condiments & Sauces', 'ranch': 'Condiments & Sauces',
  'caesar dressing': 'Condiments & Sauces', 'balsamic': 'Condiments & Sauces',
  'vinegar': 'Condiments & Sauces', 'sriracha': 'Condiments & Sauces',
  'buffalo sauce': 'Condiments & Sauces', 'bbq sauce': 'Condiments & Sauces',
  'chili sauce': 'Condiments & Sauces', 'stir fry sauce': 'Condiments & Sauces',
  'jam': 'Condiments & Sauces', 'jelly': 'Condiments & Sauces',
  // Syrups & Sweeteners
  'vanilla syrup': 'Syrups & Sweeteners', 'hazelnut syrup': 'Syrups & Sweeteners',
  'caramel syrup': 'Syrups & Sweeteners', 'pumpkin spice syrup': 'Syrups & Sweeteners',
  'lavender syrup': 'Syrups & Sweeteners', 'brown sugar syrup': 'Syrups & Sweeteners',
  'simple syrup': 'Syrups & Sweeteners', 'coffee syrup': 'Syrups & Sweeteners',
  'flavored syrup': 'Syrups & Sweeteners', 'torani': 'Syrups & Sweeteners',
  'monin': 'Syrups & Sweeteners', 'maple syrup': 'Syrups & Sweeteners',
  'corn syrup': 'Syrups & Sweeteners', 'golden syrup': 'Syrups & Sweeteners',
  'date syrup': 'Syrups & Sweeteners', 'agave syrup': 'Syrups & Sweeteners',
  'brown rice syrup': 'Syrups & Sweeteners', 'coconut nectar': 'Syrups & Sweeteners',
  'treacle': 'Syrups & Sweeteners', 'molasses': 'Syrups & Sweeteners',
  'honey': 'Syrups & Sweeteners', 'agave': 'Syrups & Sweeteners',
  'syrup': 'Syrups & Sweeteners', 'sweetener': 'Syrups & Sweeteners',
  'stevia': 'Syrups & Sweeteners', 'monk fruit': 'Syrups & Sweeteners',
  // Drinks
  'orange juice': 'Drinks', 'apple juice': 'Drinks', 'grape juice': 'Drinks',
  'cranberry juice': 'Drinks', 'coconut water': 'Drinks', 'sparkling water': 'Drinks',
  'protein shake': 'Drinks', 'energy drink': 'Drinks', 'sports drink': 'Drinks',
  'juice': 'Drinks', 'wine': 'Drinks', 'beer': 'Drinks', 'cider': 'Drinks',
  'hard seltzer': 'Drinks', 'kombucha': 'Drinks', 'smoothie': 'Drinks',
  'lemonade': 'Drinks', 'limeade': 'Drinks', 'soda': 'Drinks',
  'seltzer': 'Drinks', 'tonic water': 'Drinks', 'club soda': 'Drinks',
  'water': 'Drinks', 'milk alternative': 'Drinks',
  // Coffee & Tea
  'coffee bean': 'Coffee & Tea', 'ground coffee': 'Coffee & Tea',
  'instant coffee': 'Coffee & Tea', 'k-cup': 'Coffee & Tea', 'kcup': 'Coffee & Tea',
  'coffee pod': 'Coffee & Tea', 'espresso pod': 'Coffee & Tea',
  'nespresso': 'Coffee & Tea', 'keurig': 'Coffee & Tea',
  'tea bag': 'Coffee & Tea', 'loose leaf tea': 'Coffee & Tea',
  'matcha powder': 'Coffee & Tea', 'chai concentrate': 'Coffee & Tea',
  'cold brew concentrate': 'Coffee & Tea', 'coffee grounds': 'Coffee & Tea',
  'decaf': 'Coffee & Tea', 'cold brew': 'Coffee & Tea',
  'green tea': 'Coffee & Tea', 'herbal tea': 'Coffee & Tea',
  'chamomile tea': 'Coffee & Tea', 'chamomile': 'Coffee & Tea',
  'peppermint tea': 'Coffee & Tea', 'ginger tea': 'Coffee & Tea',
  'lavender tea': 'Coffee & Tea', 'rooibos': 'Coffee & Tea',
  'black tea': 'Coffee & Tea', 'oolong tea': 'Coffee & Tea', 'white tea': 'Coffee & Tea',
  'coffee': 'Coffee & Tea', 'espresso': 'Coffee & Tea', 'tea': 'Coffee & Tea',
  'matcha': 'Coffee & Tea', 'chai': 'Coffee & Tea',
  // Snacks & Sweets
  'potato chip': 'Snacks & Sweets', 'corn chip': 'Snacks & Sweets',
  'licorice': 'Snacks & Sweets', 'granola bar': 'Snacks & Sweets',
  'protein bar': 'Snacks & Sweets', 'energy bar': 'Snacks & Sweets',
  'trail mix': 'Snacks & Sweets', 'dark chocolate': 'Snacks & Sweets',
  'milk chocolate': 'Snacks & Sweets', 'white chocolate': 'Snacks & Sweets',
  'fruit snack': 'Snacks & Sweets', 'chocolate bar': 'Snacks & Sweets',
  'chocolate': 'Snacks & Sweets', 'cookie': 'Snacks & Sweets',
  'cake': 'Snacks & Sweets', 'pie': 'Snacks & Sweets',
  'popcorn': 'Snacks & Sweets', 'chips': 'Snacks & Sweets', 'pretzel': 'Snacks & Sweets',
  'cracker': 'Snacks & Sweets', 'jerky': 'Snacks & Sweets', 'gummy': 'Snacks & Sweets',
  'candy': 'Snacks & Sweets', 'brownie': 'Snacks & Sweets', 'donut': 'Snacks & Sweets',
  'cupcake': 'Snacks & Sweets', 'pudding': 'Snacks & Sweets',
  'wafer': 'Snacks & Sweets', 'fruit roll': 'Snacks & Sweets',
  'rice cake': 'Snacks & Sweets', 'cheese puff': 'Snacks & Sweets',
  'pork rind': 'Snacks & Sweets', 'nachos': 'Snacks & Sweets',
  'tortilla chip': 'Snacks & Sweets', 'veggie chip': 'Snacks & Sweets',
  'veggie straw': 'Snacks & Sweets', 'rice cracker': 'Snacks & Sweets',
  'cheese cracker': 'Snacks & Sweets', 'animal cracker': 'Snacks & Sweets',
  'graham cracker': 'Snacks & Sweets', 'peanut butter cup': 'Snacks & Sweets',
  'fruit leather': 'Snacks & Sweets', 'dried fruit': 'Snacks & Sweets',
  'puffed rice': 'Snacks & Sweets', 'popcorn cake': 'Snacks & Sweets',
  'kettle corn': 'Snacks & Sweets', 'beef jerky': 'Snacks & Sweets',
  'turkey jerky': 'Snacks & Sweets', 'meat stick': 'Snacks & Sweets',
  'slim jim': 'Snacks & Sweets', 'cheese stick': 'Snacks & Sweets',
  'babybel': 'Snacks & Sweets',
  'yogurt cup': 'Snacks & Sweets', 'applesauce pouch': 'Snacks & Sweets',
  'nut bar': 'Snacks & Sweets', 'larabar': 'Snacks & Sweets', 'rxbar': 'Snacks & Sweets',
  'kind bar': 'Snacks & Sweets', 'clif bar': 'Snacks & Sweets',
  'nutter butter': 'Snacks & Sweets', 'oreo': 'Snacks & Sweets',
  'chips ahoy': 'Snacks & Sweets', 'cheeto': 'Snacks & Sweets',
  'dorito': 'Snacks & Sweets', 'lays': 'Snacks & Sweets', 'ruffles': 'Snacks & Sweets',
  'pringles': 'Snacks & Sweets', 'goldfish': 'Snacks & Sweets',
  'wheat thin': 'Snacks & Sweets', 'triscuit': 'Snacks & Sweets',
  'snack mix': 'Snacks & Sweets', 'chex mix': 'Snacks & Sweets',
  // Frozen Foods
  'frozen pizza': 'Frozen Foods', 'frozen meal': 'Frozen Foods',
  'frozen burrito': 'Frozen Foods', 'frozen dinner': 'Frozen Foods',
  'frozen lasagna': 'Frozen Foods', 'frozen chicken': 'Frozen Foods',
  'frozen fish': 'Frozen Foods', 'frozen shrimp': 'Frozen Foods',
  'frozen vegetable': 'Frozen Foods', 'frozen veggie': 'Frozen Foods',
  'frozen fruit': 'Frozen Foods', 'frozen berry': 'Frozen Foods',
  'frozen berries': 'Frozen Foods', 'frozen mango': 'Frozen Foods',
  'frozen broccoli': 'Frozen Foods', 'frozen spinach': 'Frozen Foods',
  'frozen peas': 'Frozen Foods', 'frozen corn': 'Frozen Foods',
  'frozen edamame': 'Frozen Foods', 'frozen waffle': 'Frozen Foods',
  'frozen pancake': 'Frozen Foods', 'frozen biscuit': 'Frozen Foods',
  'toaster waffle': 'Frozen Foods', 'eggo': 'Frozen Foods',
  'tater tot': 'Frozen Foods', 'frozen fries': 'Frozen Foods',
  'french fry': 'Frozen Foods', 'fish stick': 'Frozen Foods',
  'chicken nugget': 'Frozen Foods', 'corn dog': 'Frozen Foods',
  'veggie burger': 'Frozen Foods', 'hot pocket': 'Frozen Foods',
  'pot pie': 'Frozen Foods', 'tv dinner': 'Frozen Foods',
  'ice cream': 'Frozen Foods', 'frozen yogurt': 'Frozen Foods',
  'sorbet': 'Frozen Foods', 'popsicle': 'Frozen Foods', 'gelato': 'Frozen Foods',
  // Prepared & Deli
  'rotisserie chicken': 'Prepared & Deli', 'deli salad': 'Prepared & Deli',
  'prepared meal': 'Prepared & Deli', 'heat and eat': 'Prepared & Deli',
  'ready to eat': 'Prepared & Deli', 'meal kit': 'Prepared & Deli',
  'ready meal': 'Prepared & Deli', 'mac and cheese': 'Prepared & Deli',
  'macaroni and cheese': 'Prepared & Deli', 'hello fresh': 'Prepared & Deli',
  'blue apron': 'Prepared & Deli', 'deli': 'Prepared & Deli',
  'pre-made': 'Prepared & Deli', 'party platter': 'Prepared & Deli',
  'cooked chicken': 'Prepared & Deli', 'smoked brisket': 'Prepared & Deli',
  // Supplements
  'protein powder': 'Supplements', 'whey protein': 'Supplements',
  'whey': 'Supplements', 'creatine': 'Supplements',
  'multivitamin': 'Supplements', 'fish oil': 'Supplements',
  'omega 3': 'Supplements', 'collagen': 'Supplements',
  'collagen peptide': 'Supplements', 'probiotic': 'Supplements',
  'greens powder': 'Supplements', 'super greens': 'Supplements',
  'bcaa': 'Supplements', 'pre-workout': 'Supplements', 'preworkout': 'Supplements',
  'electrolyte': 'Supplements', 'vitamin c': 'Supplements',
  'vitamin d': 'Supplements', 'zinc': 'Supplements', 'magnesium': 'Supplements',
  'iron supplement': 'Supplements', 'calcium': 'Supplements',
  'vitamin': 'Supplements', 'supplement': 'Supplements',
  // Leftovers
  'leftover': 'Leftovers', 'leftovers': 'Leftovers',
  // Herbs & Spices
  'fennel seed': 'Herbs & Spices', 'bay leaf': 'Herbs & Spices', 'lemongrass': 'Herbs & Spices',
  'fresh basil': 'Herbs & Spices', 'fresh cilantro': 'Herbs & Spices',
  'basil': 'Herbs & Spices', 'cilantro': 'Herbs & Spices', 'parsley': 'Herbs & Spices',
  'dill': 'Herbs & Spices', 'mint': 'Herbs & Spices', 'thyme': 'Herbs & Spices',
  'rosemary': 'Herbs & Spices', 'oregano': 'Herbs & Spices', 'sage': 'Herbs & Spices',
  'chive': 'Herbs & Spices', 'tarragon': 'Herbs & Spices', 'curry': 'Herbs & Spices',
  'cumin': 'Herbs & Spices', 'paprika': 'Herbs & Spices', 'cayenne': 'Herbs & Spices',
  'cinnamon': 'Herbs & Spices', 'nutmeg': 'Herbs & Spices', 'cardamom': 'Herbs & Spices',
  'allspice': 'Herbs & Spices', 'anise': 'Herbs & Spices', 'turmeric': 'Herbs & Spices',
  'ginger': 'Herbs & Spices', 'salt': 'Herbs & Spices', 'pepper flake': 'Herbs & Spices',
  'chili powder': 'Herbs & Spices', 'garlic powder': 'Herbs & Spices',
  'onion powder': 'Herbs & Spices', 'smoked paprika': 'Herbs & Spices',
  'italian seasoning': 'Herbs & Spices', 'seasoning': 'Herbs & Spices',
  'spice': 'Herbs & Spices', 'herb': 'Herbs & Spices', 'saffron': 'Herbs & Spices',
  'clove': 'Herbs & Spices', 'star anise': 'Herbs & Spices', 'coriander': 'Herbs & Spices',
};

export function getIcon(name: string): string {
  const lower = name.toLowerCase();

  // Tier 1 — product-type wins over any ingredient/flavour match.
  // "Blueberry Pomegranate Drink" → 🧃, not 🍎 (pomegranate).
  if (/\b(juice|drink|beverage|punch|nectar|cocktail|lemonade|limeade|agua fresca|agua)\b/.test(lower)) return '🧃';
  if (/\b(smoothie|shake)\b/.test(lower)) return '🥤';
  if (/\b(soda|cola|\bpop\b|sparkling water|seltzer|tonic water|club soda)\b/.test(lower)) return '🥤';
  if (/\b(energy drink|sports drink)\b/.test(lower)) return '🥤';
  if (/\b(coffee|espresso|cold brew|latte|cappuccino|americano|macchiato)\b/.test(lower)) return '☕';
  if (/\b(tea\b|matcha|kombucha|chai\b)\b/.test(lower)) return '🍵';
  if (/\b(beer\b|ale\b|lager\b|stout\b|porter\b|ipa\b|hard seltzer)\b/.test(lower)) return '🍺';
  if (/\b(wine\b|rosé|champagne|prosecco|cava|merlot|cabernet|chardonnay)\b/.test(lower)) return '🍷';
  if (/\bwater\b/.test(lower) && !/\bwatermelon\b/.test(lower)) return '💧';
  if (/\b(ice cream|frozen yogurt|sorbet|gelato|popsicle|ice pop)\b/.test(lower)) return '🍦';
  if (/\b(yogurt|kefir)\b/.test(lower)) return '🥛';
  if (/\b(granola bar|protein bar|energy bar|snack bar|nut.*bar|fruit.*bar)\b/.test(lower)) return '🍫';
  if (/\b(cookie|cookies|biscuit)\b/.test(lower)) return '🍪';
  if (/\b(candy|gummies|gummy|caramel)\b/.test(lower)) return '🍬';
  if (/\b(cereal|granola|oatmeal|\boats\b)\b/.test(lower)) return '🥣';
  if (/\b(pizza)\b/.test(lower)) return '🍕';
  if (/\b(soup\b|stew\b|chili\b|bisque)\b/.test(lower)) return '🍲';

  // Tier 2 — longest-key ingredient match (existing behaviour).
  const sorted = Object.entries(FOOD_ICONS).sort((a, b) => b[0].length - a[0].length);
  for (const [key, icon] of sorted) {
    if (key !== 'default' && lower.includes(key)) return icon;
  }
  return FOOD_ICONS.default;
}


export function getFoodCategory(name: string): string {
  // Strip packing/liquid descriptors so "tuna in water" → "tuna", etc.
  const lower = name.toLowerCase()
    .replace(/\bin (water|oil|brine|juice|syrup|sauce|tomato sauce|olive oil|broth|gravy|cream)\b/g, '')
    .replace(/\b(packed in|marinated in|preserved in)\b/g, '')
    .replace(/\s+/g, ' ').trim();

  // Strip origin/quality qualifiers that don't change the food type so
  // "organic grass-fed ground beef" → "ground beef", "wild-caught atlantic salmon" → "salmon", etc.
  const QUALIFIERS = /\b(organic|natural|fresh|raw|wild|wild-caught|farm-raised|grass-fed|grass fed|free-range|free range|pasture-raised|hormone-free|antibiotic-free|non-gmo|locally sourced|whole|sliced|diced|chopped|minced|shredded|grated|cubed|crushed|pureed|mashed|baked|roasted|grilled|steamed|air-fried|slow-cooked|smoked|cured|aged|marinated|seasoned|spiced|flavored|infused|reduced fat|low fat|fat free|full fat|light|extra|mild|medium|sharp|premium|artisan|artisanal|homemade|traditional|authentic|gourmet|imported|local|certified|lean|extra lean|boneless|bone-in|skin-on|skinless|peeled|deveined|cleaned|trimmed|halved|quartered|regular|plain|original|classic|xl|large|small|mini|baby|giant|jumbo|petite|thin|thick|atlantic|pacific|alaskan|norwegian|canadian|italian|french|greek|japanese|korean|mexican|spanish|thai|chinese|american|british|european)\b/g;
  const stripped = lower.replace(QUALIFIERS, '').replace(/\s+/g, ' ').trim();

  const sorted = Object.entries(FOOD_CATEGORIES).sort((a, b) => b[0].length - a[0].length);

  // Word-boundary match: key must not be preceded or followed by a letter.
  // Prevents "ham" matching "chamomile", "egg" matching "eggplant", etc.
  const wordMatch = (text: string, key: string): boolean => {
    const idx = text.indexOf(key);
    if (idx === -1) return false;
    const before = idx === 0 || !/[a-z]/.test(text[idx - 1]);
    const after  = idx + key.length >= text.length || !/[a-z]/.test(text[idx + key.length]);
    return before && after;
  };

  // Score a text: collect ALL matching categories, accumulate key-length points.
  // Longer keys score more, so "ground beef" (11) beats "beef" (4) alone.
  // Multiple matches for one category stack — "greek yogurt with blueberries"
  // scores Dairy=18 (greek yogurt=12 + yogurt=6) vs Fruit=9 (blueberry), so Dairy wins.
  const scoreText = (text: string): string | null => {
    const scores: Record<string, number> = {};
    for (const [key, cat] of sorted) {
      if (wordMatch(text, key)) scores[cat] = (scores[cat] ?? 0) + key.length;
    }
    const entries = Object.entries(scores);
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0];
  };

  // Normalise a string through several plural forms.
  const normForms = (text: string): string[] => [
    text.replace(/([a-z]+)ies\b/g, (_, s) => s + 'y'),
    text.replace(/([a-z]+)ves\b/g, (_, s) => s + 'f'),
    text.replace(/([a-z]{3,})es\b/g, (_, s) => s),
    text.replace(/([a-z]{3,})s\b/g,  (_, s) => s),
  ];

  // ── Pass 1: score on original ────────────────────────────────────────────
  const p1 = scoreText(lower);
  if (p1) return p1;

  // ── Pass 2: score on qualifier-stripped ─────────────────────────────────
  if (stripped !== lower) {
    const p2 = scoreText(stripped);
    if (p2) return p2;
  }

  // ── Pass 3: plural normalization on both forms ───────────────────────────
  for (const norm of [...normForms(lower), ...normForms(stripped)]) {
    if (norm !== lower && norm !== stripped) {
      const p3 = scoreText(norm);
      if (p3) return p3;
    }
  }

  // ── Pass 4: structural pattern shortcuts ─────────────────────────────────
  // These catch anything with a clear structural signal not covered by the map.
  if (/\bsyrup\b/.test(lower))                                                        return 'Syrups & Sweeteners';
  if (/\b(powder|supplement)\b/.test(lower) && /\b(protein|collagen|greens|vitamin|whey|creatine|bcaa|probiotic)\b/.test(lower)) return 'Supplements';
  if (/\bfrozen\b/.test(lower))                                                        return 'Frozen Foods';
  if (/\bberr(y|ies)\b/.test(lower))                                                   return 'Fruit';
  if (/\b(nectar|juice)\b/.test(lower) && !/\b(lemon|lime|orange|apple|grape|cran)\b/.test(lower)) return 'Drinks';
  if (/\beggs?\b/.test(lower))                                                           return 'Eggs';
  if (/\bmilk\b/.test(lower))                                                           return 'Dairy';
  if (/\b(coffee|espresso)\b/.test(lower))                                              return 'Coffee & Tea';
  if (/\btea\b/.test(lower))                                                            return 'Coffee & Tea';
  if (/\b(oil)\b/.test(lower))                                                          return 'Condiments & Sauces';
  if (/\bsauce\b/.test(lower))                                                          return 'Condiments & Sauces';
  if (/\bbutter\b/.test(lower))                                                         return 'Condiments & Sauces';
  if (/\b(spread|dressing|vinegar|marinade)\b/.test(lower))                             return 'Condiments & Sauces';
  if (/\bchips?\b/.test(lower))                                                         return 'Snacks & Sweets';
  if (/\bcrackers?\b/.test(lower))                                                      return 'Snacks & Sweets';
  if (/\bbar\b/.test(lower) && !/\bbarley\b/.test(lower))                              return 'Snacks & Sweets';
  if (/\b(supplement|vitamin|probiotic|prebiotic|mineral)\b/.test(lower))               return 'Supplements';
  if (/\b(cake|cookie|brownie|donut|pastry|tart|biscuit)\b/.test(lower))                return 'Snacks & Sweets';
  if (/\b(steak|roast|chop|loin|cutlet|rack|shank|filet)\b/.test(lower))               return 'Meat';
  if (/\b(breast|thigh|wing|drumstick|tender)\b/.test(lower))                          return 'Poultry';
  if (/\b(fillet|fillet|fin|gill)\b/.test(lower))                                       return 'Fish & Seafood';
  if (/\b(flour|dough)\b/.test(lower))                                                  return 'Baking';
  if (/\b(broth|stock|soup)\b/.test(lower))                                             return 'Canned & Jarred';

  return 'Other';
}
