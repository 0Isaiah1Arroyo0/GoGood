import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, Animated, Modal, TextInput, KeyboardAvoidingView, Platform, Switch, Linking, Alert, Image, Dimensions, Easing, Keyboard, LayoutAnimation, UIManager, PanResponder, AppState } from 'react-native';
import { useTabBarSpace } from '@/components/tab-bar-space';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SwipeRow from '@/components/swipe-row';
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { StatusBar } from 'expo-status-bar';
import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme, type ThemeColors } from '../context/theme';
import { useAuth } from '../context/auth';
import { requestNotificationPermission, rescheduleExpiryNotifications } from '../lib/notifications';
import { splitBrand } from '../lib/brands';
import * as Notifications from 'expo-notifications';
import { readTextOnDevice, parseExpiryFromText } from '../lib/ocr';
import { pushItems, pullItems, fromRow, itemKey, newItemId, markSynced, forgetSynced, resetPartnerTracking } from '../lib/sync';
import { HOUSEHOLD_KEY, HOUSEHOLD_NAME_KEY, HOUSEHOLD_ROLE_KEY, subscribeToHouseholdItems } from '../lib/household';
import { useAppDrawer } from '../components/AppDrawer';
import HeaderAddButton from '@/components/header-add-button';
import BottomSheet from '@/components/bottom-sheet';
import { unitWarning, UNIT_CHOICES } from '../lib/shopping-helpers';
import { useSubscription } from '../context/subscription';
import { isSampleItem } from '../lib/seed-items';
import { supabase } from '../lib/supabase';
import { raised, raisedGreen } from '@/components/raised';
import FoodIcon from '@/components/food-icon';
import ScanStatusStrip from '@/components/scan-status-strip';
import { showAlert } from '@/components/dialog';
import MiniCalendar from '@/components/mini-calendar';
import {
  suggestLocation, suggestUnit, dateInDays, friendlyDate, relativeDays, quickExpiryChoices,
} from '../lib/add-helpers';

type Badge = 'red' | 'amber' | 'green' | 'blue' | 'black';
type Category = 'fridge' | 'freezer' | 'pantry';
type TabView  = 'fridge' | 'freezer' | 'pantry' | 'all';
type SortBy   = 'date' | 'expiry' | 'expiryAsc' | 'alpha' | 'alphaDesc' | 'protein' | 'proteinAsc' | 'cal' | 'calAsc' | 'qty' | 'qtyAsc' | 'recent' | 'oldest' | 'category';

interface Item {
  id: number; icon: string; name: string; baseName: string; batch: number;
  qty: string; expiryDate: string; expires: string; badge: Badge; days: number;
  protein: number; carbs: number; fat: number; cal: number;
  qtyNum: number; unit: string; category: Category; addedAt: number;
  foodCategory?: string; servingSize?: string;
  ownerId?: string;   // set for household items; missing or my id = mine
}

interface HistoryItem {
  id: string;
  name: string;
  icon: string;
  unit: string;
  category: Category;
  foodCategory: string;
  protein: number;
  carbs: number;
  fat: number;
  cal: number;
  servingSize?: string;
  savedAt: number;
}

const HISTORY_KEY = 'gogood_item_history';
// "Snap your food" card: hidden for good once dismissed (per account, cleared on sign-out)
const SNAP_CARD_DISMISSED_KEY = 'gogood_snap_card_dismissed';
const HISTORY_DAYS = 30;

const BADGE_SOFT_LIGHT: Record<Badge, { bg: string; text: string }> = {
  red:   { bg: '#FEEBEB', text: '#A52020' },
  amber: { bg: '#FFF8E6', text: '#7A4A00' },
  green: { bg: '#E1F5EE', text: '#0A5740' },
  blue:  { bg: '#EBF4FF', text: '#14428A' },
  black: { bg: '#2C2C2E', text: '#FFFFFF' },
};
const BADGE_SOFT_DARK: Record<Badge, { bg: string; text: string }> = {
  red:   { bg: 'rgba(245,90,90,0.2)',   text: '#F5A0A0' },
  amber: { bg: 'rgba(245,180,60,0.2)',  text: '#F5D090' },
  green: { bg: 'rgba(93,202,165,0.2)',  text: '#5DCAA5' },
  blue:  { bg: 'rgba(100,160,255,0.2)', text: '#90C0FF' },
  black: { bg: '#2C2C2E',              text: '#FFFFFF' },
};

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

function getIcon(name: string): string {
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


function getFoodCategory(name: string): string {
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

function getStorageWarning(name: string, category: Category): string | null {
  const n = name.toLowerCase();
  const preserved = /\b(canned|can\b|jarred|jar\b|dried|dry\b|smoked|cured|pickled|preserved|powdered|dehydrated|freeze.?dried|in water|in oil|in brine|in juice|in syrup)\b/.test(n);

  // ── Pantry warnings (perishables that must be cold) ───────────────────────
  if (category === 'pantry' && !preserved) {
    if (/\b(chicken|turkey|duck|quail|beef|steak|pork|lamb|veal|bison|venison|ribs|brisket|tenderloin|sirloin|ribeye|chuck|flank|burger|meatball|meatloaf|sausage|bacon|bratwurst|chorizo|salami|pepperoni|prosciutto|pancetta|pastrami|bologna|hot dog|deli meat|lunch meat|ground beef|ground pork|ground turkey)\b/.test(n)) {
      return `Raw meat like ${name} spoils rapidly at room temperature and can grow dangerous bacteria within 2 hours. It must be stored in the Fridge (use within 2–3 days) or Freezer.`;
    }
    if (/\b(salmon|tuna|tilapia|cod|halibut|trout|snapper|swordfish|catfish|mahi|bass|flounder|mackerel|herring|sardine|anchovy|pollock|shrimp|prawn|lobster|crab|scallop|oyster|clam|mussel|squid|octopus|crawfish|seafood)\b/.test(n) && !preserved) {
      return `Fresh ${name} is extremely perishable and will spoil within hours at room temperature. It belongs in the Fridge (use within 1–2 days) or Freezer for longer storage.`;
    }
    if (/\b(milk\b|oat milk|almond milk|soy milk|skim milk|whole milk|buttermilk|kefir|yogurt|greek yogurt|sour cream|whipping cream|heavy cream|half and half|cream\b|crème)\b/.test(n)) {
      return `${name} is a perishable dairy item that will sour and become unsafe within hours outside the Fridge. It must stay refrigerated.`;
    }
    if (/\b(butter|ghee)\b/.test(n)) {
      return `${name} will go rancid at room temperature, especially in a warm pantry. Store it in the Fridge to keep it fresh, or the Freezer for long-term storage.`;
    }
    if (/\b(egg\b|eggs\b|large egg|free.range egg)\b/.test(n)) {
      return `${name} need refrigeration once purchased — storing them in the Pantry significantly reduces shelf life and increases the risk of bacterial growth like Salmonella.`;
    }
    if (/\b(cheddar|mozzarella|brie|camembert|gouda|feta|ricotta|cottage cheese|cream cheese|string cheese|parmesan|gruyere|provolone|swiss cheese|american cheese|bocconcini|halloumi)\b/.test(n) || (/\bcheese\b/.test(n) && !/\b(rice cake|cheez|cheeto)\b/.test(n))) {
      return `${name} is a perishable cheese that will spoil and grow mold quickly at room temperature. It needs to stay in the Fridge.`;
    }
    if (/\b(tofu|tempeh|seitan)\b/.test(n)) {
      return `${name} is highly perishable and must be refrigerated. Pantry storage will cause rapid spoilage — it needs to be in the Fridge or Freezer.`;
    }
    if (/\b(lettuce|spinach|arugula|kale|chard|collard|watercress|endive|radicchio|microgreen|spring mix|mixed greens|baby spinach|romaine)\b/.test(n)) {
      return `${name} wilts and deteriorates quickly at room temperature. It needs to stay in the Fridge to remain crisp and safe to eat.`;
    }
    if (/\b(broccoli|cauliflower|brussels sprout|asparagus|mushroom|zucchini|cucumber|celery|leek)\b/.test(n)) {
      return `${name} loses freshness and nutrients quickly outside the Fridge. Store it refrigerated for best quality.`;
    }
    if (/\b(strawberr|blueberr|raspberr|blackberr|cranberr|cherr)\b/.test(n)) {
      return `Fresh ${name} will mold within 1–2 days at room temperature. Refrigerate them immediately to extend shelf life.`;
    }
    if (/\b(avocado)\b/.test(n)) {
      return `Once ripe, ${name} should move to the Fridge to slow browning and spoilage. At room temperature it will over-ripen very quickly.`;
    }
    if (/\b(smoked salmon|lox)\b/.test(n)) {
      return `${name} is cured but still perishable — once opened it must stay refrigerated. The Pantry is not suitable after opening.`;
    }
    if (/\b(miso|tahini)\b/.test(n)) {
      return `${name} should be refrigerated after opening to prevent spoilage and preserve flavor. The Pantry is only suitable for an unopened, sealed container.`;
    }
    if (/\b(fresh herb|fresh basil|fresh cilantro|fresh parsley|fresh dill|fresh mint|fresh thyme|fresh rosemary|fresh chive|fresh tarragon|fresh sage)\b/.test(n)) {
      return `Fresh ${name} wilts and loses potency rapidly at room temperature. Keep it in the Fridge — stand stems in a small glass of water for best results.`;
    }
    if (/\b(hummus)\b/.test(n)) {
      return `${name} must be refrigerated — it contains chickpeas and oil that will spoil quickly at room temperature. Always store it in the Fridge.`;
    }
    if (/\b(guacamole)\b/.test(n)) {
      return `${name} browns and spoils very quickly at room temperature. It needs to stay in the Fridge; press plastic wrap directly onto the surface to slow oxidation.`;
    }
    if (/\b(fresh pasta|fresh gnocchi|fresh ravioli|fresh tortellini|fresh lasagna sheet)\b/.test(n)) {
      return `Fresh ${name} is highly perishable and must be refrigerated. Dry or shelf-stable pasta is fine in the Pantry, but fresh pasta will spoil within hours outside the Fridge.`;
    }
    if (/\b(fresh.?squeezed juice|fresh juice|cold.?pressed juice|raw juice)\b/.test(n)) {
      return `${name} has no preservatives and will ferment and spoil rapidly at room temperature. It must be kept in the Fridge and used within 2–3 days.`;
    }
    if (/\b(mayo|mayonnaise|ranch|caesar dressing|aioli|tartar sauce|remoulade)\b/.test(n)) {
      return `${name} contains eggs and will spoil quickly at room temperature. Once opened it must stay in the Fridge — even commercial varieties.`;
    }
    if (/\b(opened nut butter|natural peanut butter|natural almond butter|natural cashew butter)\b/.test(n)) {
      return `Natural ${name} contains no stabilizers and the oils will go rancid at room temperature. Refrigerate it after opening to keep it fresh.`;
    }
    if (/\b(probiotic|live culture|active culture)\b/.test(n)) {
      return `${name} contains live cultures that will die off and the product will spoil without refrigeration. It must be kept in the Fridge at all times.`;
    }
    if (/\b(kombucha)\b/.test(n) && !/\b(bottled|pasteurized)\b/.test(n)) {
      return `Unpasteurized ${name} is alive and will over-ferment and become unsafe at room temperature. Keep it refrigerated.`;
    }
  }

  // ── Fridge/Pantry warnings (frozen items that must stay frozen) ───────────
  if (category !== 'freezer') {
    if (/\b(ice cream|gelato|sorbet|sherbet|popsicle|ice pop|frozen yogurt)\b/.test(n)) {
      return `${name} must be kept frozen — it will melt and become unsafe in the ${category === 'fridge' ? 'Fridge' : 'Pantry'}. Store it in the Freezer.`;
    }
    if (/\bfrozen\b/.test(n) && /\b(pizza|meal|burrito|waffle|dumpling|dinner|entree|nugget|fries|tater|pot pie|edamame|corn|pea|broccoli|berry|berries|shrimp|chicken|beef|mango|smoothie|açaí|acai)\b/.test(n)) {
      return `${name} is a frozen product and must stay in the Freezer. In the ${category === 'fridge' ? 'Fridge' : 'Pantry'} it will thaw and spoil.`;
    }
  }

  // ── Fridge warnings (items damaged by refrigeration — better in pantry) ───
  if (category === 'fridge') {
    if (/\b(potato\b|potatoes\b|russet|yukon gold|red potato|fingerling)\b/.test(n) && !/\b(sweet potato|mashed|cooked|baked|fried)\b/.test(n)) {
      return `Whole ${name} should not be refrigerated — the cold converts their starches to sugar, causing a gritty texture and dark color when cooked. Store them in a cool, dark Pantry instead.`;
    }
    if (/\b(onion\b|onions\b|yellow onion|red onion|white onion|vidalia)\b/.test(n) && !/\b(green onion|spring onion|scallion|caramelized|cooked|chopped|diced|sliced)\b/.test(n)) {
      return `Whole ${name} shouldn't be refrigerated — the humidity causes rapid mold and softening. Store them in a cool, dry, ventilated Pantry away from potatoes.`;
    }
    if (/\b(garlic\b|head of garlic|garlic bulb|whole garlic)\b/.test(n) && !/\b(minced|chopped|roasted|garlic powder|garlic salt|peeled|clove)\b/.test(n)) {
      return `Whole ${name} heads do best in a cool, dry Pantry with good airflow. Refrigerating them can cause sprouting and mold — only move peeled cloves to the Fridge.`;
    }
    if (/\b(banana\b|bananas\b)\b/.test(n) && !/\b(frozen|overripe|smoothie)\b/.test(n)) {
      return `${name} don't belong in the Fridge — the cold turns their skin black within hours and damages the fruit's texture and sweetness. Store them at room temperature.`;
    }
    if (/\b(whole tomato|tomatoes\b|tomato\b)\b/.test(n) && !/\b(cherry tomato|sun-dried|canned|diced|cooked|paste|sauce|chopped|sliced|cut)\b/.test(n)) {
      return `Whole ${name} lose their flavor and develop a mealy texture in the Fridge. Store uncut tomatoes at room temperature and only refrigerate once cut.`;
    }
    if (/\b(bread\b|sourdough|baguette|loaf|white bread|whole wheat bread|brioche|pita bread)\b/.test(n) && !/\b(crumb|crouton|frozen|dough)\b/.test(n)) {
      return `${name} goes stale up to 3× faster in the Fridge due to starch retrogradation. Keep it in a bread box or bag at room temperature, or slice and freeze for long-term storage.`;
    }
    if (/\b(coffee bean|coffee ground|whole bean|ground coffee|espresso bean)\b/.test(n)) {
      return `${name} absorbs moisture and odors from the Fridge, which dulls the flavor. Store it in an airtight container in the Pantry away from heat and light.`;
    }
    if (/\b(winter squash|butternut squash|acorn squash|spaghetti squash|kabocha|pumpkin\b|whole pumpkin)\b/.test(n) && !/\b(cut|cooked|puree|canned|roasted|peeled)\b/.test(n)) {
      return `Whole ${name} is shelf-stable and keeps for weeks in a cool, dry Pantry. Refrigeration can cause surface damage — only move it to the Fridge once cut or cooked.`;
    }
    if (/\b(watermelon\b|cantaloupe\b|honeydew\b|whole melon)\b/.test(n) && !/\b(cut|sliced|cubed|diced)\b/.test(n)) {
      return `A whole uncut ${name} is best stored at room temperature — cold halts the antioxidant development inside. Move it to the Fridge only after cutting.`;
    }
    if (/\b(mango\b|pineapple\b|papaya\b|peach\b|nectarine\b|plum\b|apricot\b)\b/.test(n) && !/\b(cut|sliced|ripe|overripe|frozen|dried)\b/.test(n)) {
      return `Unripe ${name} should be left at room temperature to ripen fully — cold air stops the ripening process. Once ripe, it can move to the Fridge to extend freshness.`;
    }
    if (/\b(honey\b)\b/.test(n) && !/\b(hot|warm|manuka)\b/.test(n)) {
      return `${name} doesn't need refrigeration and will crystallize and harden in the Fridge, making it hard to use. Store it sealed in the Pantry — it keeps indefinitely at room temperature.`;
    }
    if (/\b(hot sauce|tabasco|sriracha)\b/.test(n)) {
      return `${name} is shelf-stable thanks to its vinegar and salt content — refrigerating it is optional and may thicken it. The Pantry is perfectly fine for long-term storage.`;
    }
  }

  // ── Freezer warnings (items damaged by freezing — shouldn't be frozen) ────
  if (category === 'freezer') {
    if (/\b(olive oil|vegetable oil|coconut oil|avocado oil|sesame oil|canola oil|sunflower oil|grapeseed oil|oil\b)\b/.test(n)) {
      return `${name} doesn't need freezing — most oils will solidify and cloud in the Freezer. Store it in the Pantry at room temperature.`;
    }
    if (!preserved && /\b(rice\b|pasta\b|penne|spaghetti|fettuccine|rigatoni|linguine|flour\b|sugar\b|oat\b|oats\b|cereal\b|quinoa|barley|couscous|cornmeal|breadcrumb|panko|cracker\b|crackers\b|chip\b|chips\b|popcorn)\b/.test(n)) {
      return `${name} is a shelf-stable dry good — the Freezer adds unnecessary moisture and can make it stale or clumpy. The Pantry is the right place for it.`;
    }
    if (/\b(can\b|canned|jarred|broth\b|stock\b|soup\b|tomato sauce|tomato paste|marinara|coconut milk|applesauce)\b/.test(n)) {
      return `${name} is shelf-stable and doesn't need freezing. Freezing canned or jarred goods can cause containers to crack or burst. Store it in the Pantry.`;
    }
    if (/\b(vinegar|soy sauce|fish sauce|worcestershire|hot sauce|sriracha|ketchup|mustard\b|bbq sauce|teriyaki|hoisin|relish|pickle)\b/.test(n)) {
      return `${name} doesn't benefit from freezing — it can separate or change texture. Store it in the Pantry or Fridge after opening.`;
    }
    if (/\b(honey\b|maple syrup|agave|molasses|jam\b|jelly\b|preserves)\b/.test(n)) {
      return `${name} is shelf-stable and doesn't need refrigerating or freezing. It stores perfectly in the Pantry at room temperature.`;
    }
    if (/\b(cumin|paprika|cinnamon|nutmeg|turmeric|oregano|thyme|rosemary|sage|curry|cayenne|chili powder|garlic powder|onion powder|allspice|cardamom|coriander|salt\b|pepper\b|seasoning|spice blend)\b/.test(n) && !preserved) {
      return `${name} is a dry spice — moisture from the Freezer will cause clumping and dull the flavor. Keep it in a cool, dry Pantry instead.`;
    }
    if (/\b(lettuce|spinach|arugula|kale|chard|collard|romaine|spring mix|mixed greens|baby spinach|watercress|endive|radicchio)\b/.test(n) && !preserved) {
      return `${name} is mostly water and will turn into limp, mushy leaves when frozen and thawed. It must be kept in the Fridge — don't freeze it.`;
    }
    if (/\b(cucumber\b|cucumbers\b)\b/.test(n) && !preserved) {
      return `${name} has extremely high water content and will become watery and mushy when frozen. Store it in the Fridge and use within a week.`;
    }
    if (/\b(whole potato|raw potato|russet potato|yukon gold potato|red potato)\b/.test(n) && !/\b(mashed|cooked|baked|fries|fried|tater)\b/.test(n)) {
      return `Raw ${name} should not be frozen — the water inside crystallizes and destroys the cell structure, turning them grainy and inedible when thawed. Store in a cool, dark Pantry.`;
    }
    if (/\b(mayo\b|mayonnaise\b|aioli\b|hollandaise)\b/.test(n)) {
      return `${name} will completely separate and become grainy when frozen — the emulsion breaks and cannot be repaired. Keep it in the Fridge; it doesn't belong in the Freezer.`;
    }
    if (/\b(whole egg\b|egg in shell|raw egg)\b/.test(n)) {
      return `Whole ${name} in their shell should never be frozen — liquid inside expands and cracks the shell, creating a mess and food safety risk. Freeze beaten eggs in a container instead.`;
    }
    if (/\b(soda\b|cola\b|sparkling water|carbonated|fizzy drink|sparkling juice|energy drink)\b/.test(n)) {
      return `${name} will expand when frozen and burst its container — this is dangerous and will make a mess in your Freezer. Store carbonated drinks in the Fridge or Pantry.`;
    }
    if (/\b(brie|camembert|ricotta|cottage cheese|cream cheese|mascarpone|soft cheese)\b/.test(n) || (/\b(ricotta|cottage)\b/.test(n))) {
      return `${name} has a high moisture content that causes it to become grainy and crumbly when frozen. Keep soft cheeses in the Fridge and use within their best-by date.`;
    }
    if (/\b(yogurt\b|greek yogurt|plain yogurt)\b/.test(n) && !/\b(frozen yogurt)\b/.test(n)) {
      return `${name} will separate and become watery and grainy once thawed — the texture is significantly worse after freezing. It belongs in the Fridge, not the Freezer.`;
    }
    if (/\b(cream.based sauce|alfredo|béchamel|white sauce|cream sauce|gravy)\b/.test(n)) {
      return `${name} will separate and curdle when frozen and reheated. Dairy-based sauces are best made fresh or stored in the Fridge for up to 3–4 days.`;
    }
    if (/\b(cooked pasta|cooked rice|cooked noodle)\b/.test(n)) {
      return `${name} tends to become mushy and waterlogged after freezing. It keeps well in the Fridge for 3–5 days — freeze uncooked pasta or rice instead for best results.`;
    }
    if (/\b(raw potato|raw celery|raw cucumber|radish|raw turnip|jicama)\b/.test(n)) {
      return `${name} has high water content and will turn mushy when frozen. These vegetables are best stored in the Fridge and eaten fresh.`;
    }
    if (/\b(gelatin|jello|pudding)\b/.test(n) && !/\b(gelatin powder|unflavored gelatin)\b/.test(n)) {
      return `Set ${name} will weep liquid and lose its texture when frozen. Keep it in the Fridge and consume within a few days.`;
    }
    if (/\b(fried food|fried chicken|fried fish|french fry|french fries|tempura|schnitzel)\b/.test(n) && !/\b(frozen)\b/.test(n)) {
      return `Freshly ${name} will lose its crispy coating and become soggy when frozen and thawed. Store leftovers in the Fridge and reheat in an oven or air fryer within 2 days.`;
    }
    if (/\b(wine\b|beer\b|champagne\b|sparkling wine|prosecco|cava)\b/.test(n)) {
      return `${name} should not be frozen — carbonated varieties will burst, and wine loses its character and structure when frozen. Store in a cool Pantry or wine fridge.`;
    }
    if (/\b(coffee\b|cold brew\b|espresso\b|coffee bean|coffee ground)\b/.test(n)) {
      return `${name} absorbs freezer odors and moisture, which dulls the flavor. Store it in an airtight container in the Pantry — whole beans stay freshest up to a month after opening.`;
    }
  }

  return null;
}

// Always re-derives when stored value is 'Other' or missing
function resolveCategory(item: { foodCategory?: string; baseName?: string; name?: string }): string {
  // Only trust a saved category if it's one the inventory knows how to display —
  // scans/AI can return names like "Produce" that would otherwise make items invisible.
  if (item.foodCategory && item.foodCategory !== 'Other' && CATEGORY_ORDER.includes(item.foodCategory)) {
    return item.foodCategory;
  }
  const guessed = getFoodCategory(item.baseName || item.name || '');
  return CATEGORY_ORDER.includes(guessed) ? guessed : 'Other';
}

function categoryFromOffTags(tags: string[]): string {
  const t = tags.join(' ').toLowerCase();
  if (/\b(meats?|beef|pork|lamb|veal|deli|charcuterie)\b/.test(t))          return 'Meat';
  if (/\b(poultry|chicken|turkey|duck)\b/.test(t))                          return 'Poultry';
  if (/\b(fish|seafood|salmon|tuna|shrimps?|shellfishes?)\b/.test(t))       return 'Fish & Seafood';
  if (/\b(dairies|dairy|milks?|cheeses?|yogurts?|butters?|creams?)\b/.test(t)) return 'Dairy';
  if (/\beggs?\b/.test(t)) return 'Eggs';
  if (/\b(legumes?|beans?|lentils?|chickpeas?|tofu|tempeh|soy)\b/.test(t)) return 'Legumes & Beans';
  if (/\b(nuts?|seeds?|almonds?|cashews?|peanuts?|walnuts?)\b/.test(t))    return 'Nuts & Seeds';
  if (/\b(vegetables?|greens|salads?)\b/.test(t))                          return 'Vegetables';
  if (/\b(fruits?)\b/.test(t))                                              return 'Fruit';
  if (/\b(breads?|cereals?|pastas?|grains?|noodles?|crackers?|biscuits?)\b/.test(t)) return 'Bread & Grains';
  if (/\b(canned|jarred|preserved|tinned|conserves?)\b/.test(t))            return 'Canned & Jarred';
  if (/\b(baking|pastry|confection)\b/.test(t))                             return 'Baking';
  if (/\b(condiments?|sauces?|dressings?|spreads?|oils?|vinegars?)\b/.test(t)) return 'Condiments & Sauces';
  if (/\b(beverages?|drinks?|juices?|sodas?|waters?|coffees?|teas?|smoothies?)\b/.test(t)) return 'Drinks';
  if (/\b(snacks?|sweets?|candies|chocolates?|cookies?|chips|confectionery)\b/.test(t)) return 'Snacks & Sweets';
  if (/\b(spices?|herbs?|seasonings?)\b/.test(t))                           return 'Herbs & Spices';
  return '';
}

const CATEGORY_ORDER = [
  'Meat', 'Poultry', 'Fish & Seafood', 'Dairy', 'Eggs',
  'Vegetables', 'Fruit', 'Legumes & Beans', 'Nuts & Seeds',
  'Bread & Grains', 'Canned & Jarred', 'Baking',
  'Condiments & Sauces', 'Syrups & Sweeteners', 'Drinks', 'Coffee & Tea',
  'Snacks & Sweets', 'Frozen Foods', 'Prepared & Deli',
  'Supplements', 'Herbs & Spices', 'Leftovers', 'Other',
];

// Line icon shown in each inventory category header
const CATEGORY_GLYPHS: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  'Meat': 'food-steak', 'Poultry': 'food-drumstick-outline', 'Fish & Seafood': 'fish',
  'Dairy': 'cow', 'Eggs': 'egg-fried', 'Vegetables': 'carrot', 'Fruit': 'food-apple-outline',
  'Legumes & Beans': 'seed-outline', 'Nuts & Seeds': 'peanut-outline',
  'Bread & Grains': 'bread-slice-outline', 'Canned & Jarred': 'food-variant', 'Baking': 'muffin',
  'Condiments & Sauces': 'bottle-tonic-outline', 'Syrups & Sweeteners': 'beehive-outline',
  'Drinks': 'cup-outline', 'Coffee & Tea': 'coffee-outline',
  'Snacks & Sweets': 'cookie-outline', 'Frozen Foods': 'snowflake', 'Prepared & Deli': 'food-takeout-box-outline',
  'Supplements': 'pill', 'Herbs & Spices': 'leaf', 'Leftovers': 'pot-steam-outline', 'Other': 'silverware-fork-knife',
};

function getDaysLeft(d: string): number {
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.ceil((new Date(d).getTime() - today.getTime()) / 86400000);
}

// Sorts soonest first. Items with no date come back as Infinity, so they go last.
function daysForSort(i: { expiryDate: string }): number {
  const d = getDaysLeft(i.expiryDate);
  return isNaN(d) ? Infinity : d;
}
const soonestFirst = (a: { expiryDate: string }, b: { expiryDate: string }) => {
  const x = daysForSort(a), y = daysForSort(b);
  return x === y ? 0 : x - y;
};

function getBadge(days: number, cat: string): Badge {
  if (days < 0) return 'black';
  if (cat === 'freezer') return 'blue';
  if (days === 0) return 'red';
  if (days <= 5) return 'amber';
  return 'green';
}

function getExpiryText(days: number): string {
  if (isNaN(days)) return 'no date';
  if (days < 0) return 'expired';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return days + ' days';
}

const SORT_LABELS: Record<SortBy, string> = {
  date:        'By Date',
  expiry:      'Expiring First',
  expiryAsc:   'Freshest First',
  alpha:       'A → Z',
  alphaDesc:   'Z → A',
  protein:     'Most Protein',
  proteinAsc:  'Least Protein',
  cal:         'Most Calories',
  calAsc:      'Least Calories',
  qty:         'Most Quantity',
  qtyAsc:      'Least Quantity',
  recent:      'Recently Added',
  oldest:      'Oldest Added',
  category:    'By Category',
};


// Sort options laid out as labeled rows of two in the Sort & Filter sheet.
const SORT_ROWS: { title: string; options: [SortBy, string][] }[] = [
  { title: 'Expiry',     options: [['expiry', 'Soonest'],  ['expiryAsc', 'Freshest']] },
  { title: 'Name',       options: [['alpha', 'A → Z'],     ['alphaDesc', 'Z → A']] },
  { title: 'Date added', options: [['recent', 'Newest'],   ['oldest', 'Oldest']] },
  { title: 'Quantity',   options: [['qty', 'Most'],        ['qtyAsc', 'Least']] },
  { title: 'Protein',    options: [['protein', 'Most'],    ['proteinAsc', 'Least']] },
  { title: 'Calories',   options: [['cal', 'Most'],        ['calAsc', 'Least']] },
];

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const NUTRITION_FILTERS = [
  { key: 'highProtein', label: 'High Protein', desc: '≥ 15g', emoji: '💪' },
  { key: 'lowCal',      label: 'Low Cal',      desc: '< 150', emoji: '🍃' },
  { key: 'lowCarb',     label: 'Low Carb',     desc: '< 15g', emoji: '🥑' },
  { key: 'highFat',     label: 'High Fat',     desc: '≥ 10g', emoji: '🧈' },
] as const;

const emptyForm = () => ({
  name: '', qty: '1', unit: '', expiryDate: '', category: 'fridge' as Category,
  protein: '', carbs: '', fat: '', cal: '', foodCategory: '', icon: '', servingSize: '',
});

const SCREEN_H      = Dimensions.get('window').height;
const SUPABASE_URL  = process.env.EXPO_PUBLIC_SUPABASE_URL  ?? '';
const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Soft fade drawn over the top edge of a scroll area, so content dissolves into the
// background instead of being cut off. Uses React Native's native CSS gradient
// (New Architecture), so it's one smooth surface — no banding.
const TOP_FADE_H = 44;
const INVENTORY_FADE_H = 36; // shorter fade for the main inventory list under the sort bar

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(ch => ch + ch).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Eased stops (smoothstep) so the fade looks natural instead of linear.
const FADE_STOPS = [0, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 1];

function TopFade({ color, height = TOP_FADE_H }: { color: string; height?: number }) {
  const [r, g, b] = hexToRgb(color);
  const stops = FADE_STOPS.map(t => {
    // Solid for the first quarter so the clipped edge of the list never shows, then eased
    const u = Math.min(1, Math.max(0, (t - 0.25) / 0.75));
    const alpha = 1 - u * u * (3 - 2 * u);
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)}) ${Math.round(t * 100)}%`;
  }).join(', ');
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', top: 0, left: 0, right: 0, height,
        experimental_backgroundImage: `linear-gradient(to bottom, ${stops})`,
      }}
    />
  );
}

// Little line icons that burst out when an item is used up or thrown out
const GOOD_CONFETTI: (keyof typeof Ionicons.glyphMap)[] = ['leaf', 'sparkles', 'heart', 'leaf', 'star', 'sparkles', 'leaf', 'heart'];
const BAD_CONFETTI:  (keyof typeof Ionicons.glyphMap)[] = ['leaf-outline', 'cash-outline', 'trash-outline', 'rainy-outline', 'leaf-outline', 'cash-outline', 'trash-outline', 'rainy-outline'];

function ConfettiBlast({ good, onDone }: { good: boolean; onDone: () => void }) {
  const emojis = good ? GOOD_CONFETTI : BAD_CONFETTI;
  const N = emojis.length;

  const anims = useRef(
    Array.from({ length: N }, () => ({
      x:  new Animated.Value(0),
      y:  new Animated.Value(0),
      op: new Animated.Value(1),
      sc: new Animated.Value(0),
    }))
  ).current;

  const spread = useRef(
    Array.from({ length: N }, (_, i) => ({
      angle: (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.7,
      dist:  55 + Math.random() * 90,
      size:  8 + Math.floor(Math.random() * 8),
    }))
  ).current;

  useEffect(() => {
    const all = anims.map((a, i) => {
      const dx = Math.cos(spread[i].angle) * spread[i].dist;
      const dy = Math.sin(spread[i].angle) * spread[i].dist;
      return Animated.parallel([
        Animated.spring(a.sc, { toValue: 1, damping: 9, stiffness: 280, useNativeDriver: true }),
        Animated.timing(a.x,  { toValue: dx, duration: 620, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(a.y,  { toValue: dy, duration: 620, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(240),
          Animated.timing(a.op, { toValue: 0, duration: 380, useNativeDriver: true }),
        ]),
      ]);
    });
    Animated.parallel(all).start(onDone);
  }, []);

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 999, elevation: 999 }]} pointerEvents="none">
      {anims.map((a, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: '46%' as any,
            left: '46%' as any,
            opacity: a.op,
            transform: [{ translateX: a.x }, { translateY: a.y }, { scale: a.sc }],
          }}
        >
          <Ionicons name={emojis[i]} size={spread[i].size + 6} color={good ? (i % 2 ? '#23B385' : '#6DD4B0') : (i % 2 ? '#D0644F' : '#B9A99A')} />
        </Animated.View>
      ))}
    </View>
  );
}

// Detect an image's real format from its base64 header. The picker can return PNG
// (e.g. screenshots), and the AI service rejects images labeled with the wrong type.
function imageMimeFromBase64(b64: string): string {
  if (b64.startsWith('iVBOR'))  return 'image/png';
  if (b64.startsWith('R0lGOD')) return 'image/gif';
  if (b64.startsWith('UklGR'))  return 'image/webp';
  return 'image/jpeg';
}

// ─── Barcode Scan Strip ────────────────────────────────────────────────────────
function BarcodeScanStrip({ visible, scanSuccess, scannedEmoji, scannedName }: {
  visible: boolean;
  scanSuccess: boolean | null;
  scannedEmoji: string;
  scannedName: string;
}) {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace(); // sit above the floating bottom bar
  const translateY = useRef(new Animated.Value(120)).current;
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;
  const dotLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (visible) {
      dot1.setValue(0.3); dot2.setValue(0.3); dot3.setValue(0.3);
      Animated.spring(translateY, { toValue: 0, damping: 22, stiffness: 260, useNativeDriver: true }).start();
      dotLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(dot1, { toValue: 1,   duration: 220, useNativeDriver: true }),
          Animated.timing(dot1, { toValue: 0.3, duration: 220, useNativeDriver: true }),
          Animated.timing(dot2, { toValue: 1,   duration: 220, useNativeDriver: true }),
          Animated.timing(dot2, { toValue: 0.3, duration: 220, useNativeDriver: true }),
          Animated.timing(dot3, { toValue: 1,   duration: 220, useNativeDriver: true }),
          Animated.timing(dot3, { toValue: 0.3, duration: 220, useNativeDriver: true }),
        ])
      );
      dotLoopRef.current.start();
    } else {
      dotLoopRef.current?.stop();
      dot1.setValue(0.3); dot2.setValue(0.3); dot3.setValue(0.3);
      Animated.timing(translateY, { toValue: 120, duration: 200, useNativeDriver: true }).start();
    }
    return () => dotLoopRef.current?.stop();
  }, [visible]);

  useEffect(() => {
    if (scanSuccess !== null) {
      dotLoopRef.current?.stop();
      dot1.setValue(0.3); dot2.setValue(0.3); dot3.setValue(0.3);
    }
  }, [scanSuccess]);

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={{
        position: 'absolute', bottom: tabSpace + 8, left: 16, right: 16,
        paddingBottom: 16,
        paddingTop: 18, paddingHorizontal: 24,
        backgroundColor: '#0A5740',
        borderRadius: 16,
        shadowColor: '#000', shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.2, shadowRadius: 10, elevation: 10,
        opacity: translateY.interpolate({ inputRange: [0, 120], outputRange: [1, 0] }),
        transform: [{ translateY: translateY.interpolate({ inputRange: [0, 120], outputRange: [0, 40] }) }],
        zIndex: 1001,
      }}
    >
      {scanSuccess === null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
            {([dot1, dot2, dot3] as Animated.Value[]).map((dot, i) => (
              <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5DCAA5', opacity: dot }} />
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600', fontFamily: 'Fraunces_400Regular' }}>looking up product</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 }}>Searching Open Food Facts…</Text>
          </View>
        </View>
      ) : scanSuccess === true ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <FoodIcon emoji={scannedEmoji} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#5DCAA5', fontSize: 13, fontWeight: '700' }}>Found it</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '500', marginTop: 1 }} numberOfLines={1}>{scannedName}</Text>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Text style={{ fontSize: 20, color: '#F6B8AC' }}>✕</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#F6B8AC', fontSize: 14, fontWeight: '600' }}>not in database</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 1 }}>try adding nutrition manually</Text>
          </View>
        </View>
      )}
    </Animated.View>
  );
}

function makeSeedItems(): Item[] {
  const s = (icon: string, name: string, qty: string, unit: string, cat: Category, daysOffset: number, protein: number, carbs: number, fat: number, cal: number): Item => {
    const today = new Date(); today.setHours(0,0,0,0);
    const exp = new Date(today); exp.setDate(today.getDate() + daysOffset);
    const expiryDate = exp.toISOString().slice(0,10);
    const days = daysOffset;
    return {
      id: Date.now() + Math.floor(Math.random() * 1e9),
      icon, name, baseName: name,
      batch: 1, qty, unit,
      expiryDate, expires: getExpiryText(days),
      badge: getBadge(days, cat), days,
      protein, carbs, fat, cal,
      qtyNum: parseFloat(qty) || 1,
      category: cat,
      addedAt: Date.now(),
      foodCategory: getFoodCategory(name),
    };
  };
  return [
    // ── Fridge — Meat ─────────────────────────────────────────────────────────
    s('🥩', 'Ground Beef 80/20',         '1',   'lb',     'fridge',  1, 17,  0, 20, 254),
    s('🥩', 'Chicken Breast',            '2',   'lbs',    'fridge',  2, 31,  0,  3, 165),
    s('🥓', 'Applewood Smoked Bacon',    '12',  'oz',     'fridge',  7, 10,  0, 22, 240),
    s('🥩', 'Pork Tenderloin',           '1',   'lb',     'fridge',  3, 26,  0,  4, 143),
    s('🥓', 'Deli Turkey Slices',        '9',   'oz',     'fridge',  5, 18,  2,  2, 100),
    // ── Fridge — Fish & Seafood ───────────────────────────────────────────────
    s('🐟', 'Atlantic Salmon Fillet',    '6',   'oz',     'fridge',  3, 34,  0, 12, 233),
    s('🐟', 'Cod Fillet',                '8',   'oz',     'fridge',  2, 20,  0,  1,  90),
    s('🍳', 'Smoked Salmon',             '4',   'oz',     'fridge',  0, 22,  0,  6, 132),
    // ── Fridge — Dairy / Eggs ─────────────────────────────────────────────────
    s('🥛', 'Whole Milk 2%',             '1',   'gallon', 'fridge',  6,  8, 12,  5, 120),
    s('🥚', 'Large Eggs',                '12',  'ct',     'fridge', 18,  6,  1,  5,  70),
    s('🧀', 'Sharp Cheddar Block',       '8',   'oz',     'fridge', 14, 25,  0, 34, 420),
    s('🧀', 'Parmesan Wedge',            '4',   'oz',     'fridge', 21, 10,  1, 29, 420),
    s('🧀', 'Feta Cheese',               '6',   'oz',     'fridge', 10,  4,  1, 12, 140),
    s('🧀', 'Cream Cheese',              '8',   'oz',     'fridge', 12,  2,  4, 10, 100),
    s('🥛', 'Greek Yogurt Plain',        '32',  'oz',     'fridge',  9, 17,  9,  0, 100),
    s('🫙', 'Cottage Cheese',            '16',  'oz',     'fridge',  6, 14,  4,  2,  90),
    s('🥛', 'Sour Cream',                '16',  'oz',     'fridge',  8,  1,  4, 20, 200),
    s('🥛', 'Heavy Whipping Cream',      '16',  'oz',     'fridge', 14,  0,  3, 44, 414),
    s('🧈', 'Unsalted Butter',           '1',   'lb',     'fridge', 30,  0,  0, 11, 102),
    // ── Fridge — Vegetables ───────────────────────────────────────────────────
    s('🥦', 'Broccoli Florets',          '12',  'oz',     'fridge',  5,  2,  6,  0,  31),
    s('🥕', 'Baby Carrots',              '16',  'oz',     'fridge', 12,  1,  7,  0,  35),
    s('🫑', 'Bell Peppers Mix',           '3',   'ct',     'fridge',  8,  1,  6,  0,  31),
    s('🥬', 'Baby Spinach',              '5',   'oz',     'fridge',  4,  3,  3,  0,  23),
    s('🥬', 'Kale Bunch',                '1',   'bunch',  'fridge',  6,  3,  9,  1,  49),
    s('🍅', 'Cherry Tomatoes',           '10',  'oz',     'fridge',  7,  1,  4,  0,  27),
    s('🍄', 'Baby Bella Mushrooms',      '8',   'oz',     'fridge',  5,  2,  3,  0,  20),
    s('🥒', 'Persian Cucumbers',         '6',   'ct',     'fridge',  8,  1,  3,  0,  16),
    s('🌿', 'Celery Stalks',             '1',   'bunch',  'fridge', 10,  1,  3,  0,  14),
    s('🧅', 'Green Onions',              '1',   'bunch',  'fridge',  7,  1,  3,  0,  16),
    s('🌿', 'Fresh Ginger Root',         '4',   'oz',     'fridge', 30,  0,  9,  0,  40),
    s('🧄', 'Garlic Bulb',               '1',   'head',   'fridge', 21,  0,  4,  0,  18),
    // ── Fridge — Fruit ────────────────────────────────────────────────────────
    s('🥑', 'Hass Avocados',             '2',   'ct',     'fridge',  3,  2,  9, 15, 160),
    s('🍓', 'Strawberries',              '1',   'lb',     'fridge',  5,  1, 11,  0,  49),
    s('🫐', 'Blueberries',               '6',   'oz',     'fridge',  7,  1, 14,  0,  57),
    s('🍇', 'Red Seedless Grapes',       '2',   'lbs',    'fridge', 10,  1, 27,  0, 104),
    s('🍑', 'Peaches',                   '4',   'ct',     'fridge',  4,  1, 14,  0,  59),
    s('🍋', 'Lemons',                    '5',   'ct',     'fridge', 14,  0,  7,  0,  29),
    s('🍋', 'Limes',                     '6',   'ct',     'fridge', 14,  0,  7,  0,  20),
    s('🍊', 'Grapefruit',                '2',   'ct',     'fridge', 21,  1, 11,  0,  42),
    // ── Fridge — Condiments & Sauces ─────────────────────────────────────────
    s('🫙', 'Hummus Classic',            '10',  'oz',     'fridge',  7,  5,  8,  9, 140),
    s('🥑', 'Guacamole',                 '8',   'oz',     'fridge',  3,  1,  6, 11, 110),
    s('🫙', 'Ranch Dressing',            '16',  'oz',     'fridge', 30,  1,  2, 14, 140),
    s('🫙', 'Salsa Roja',                '16',  'oz',     'fridge', 21,  1,  4,  0,  20),
    s('🫙', 'Dijon Mustard',             '8',   'oz',     'fridge', 90,  1,  1,  1,  15),
    s('🫙', 'Miso Paste',                '14',  'oz',     'fridge', 45,  3, 10,  1,  56),
    s('🥫', 'Mayonnaise',                '30',  'oz',     'fridge', 90,  0,  0, 10,  90),
    // ── Fridge — Bread & Grains ───────────────────────────────────────────────
    s('🥞', 'Flour Tortillas',           '10',  'ct',     'fridge', 12,  3, 27,  3, 140),
    // ── Fridge — Drinks ───────────────────────────────────────────────────────
    s('🧃', 'Orange Juice',              '52',  'oz',     'fridge',  8,  2, 26,  0, 110),
    s('☕', 'Cold Brew Coffee',           '32',  'oz',     'fridge',  7,  0,  0,  0,   5),
    s('🥛', 'Oat Milk',                  '32',  'oz',     'fridge', 10,  1,  9,  3,  60),
    s('🧃', 'Green Juice',               '16',  'oz',     'fridge',  2,  2, 18,  0,  80),
    // ── Fridge — Herbs & Spices ───────────────────────────────────────────────
    s('🌿', 'Fresh Basil',               '1',   'bunch',  'fridge', -1,  1,  1,  0,   8),
    s('🌿', 'Cilantro',                  '1',   'bunch',  'fridge',  2,  1,  1,  0,   8),
    s('🌿', 'Flat-Leaf Parsley',         '1',   'bunch',  'fridge',  5,  1,  2,  0,  11),
    s('🌿', 'Fresh Dill',                '1',   'bunch',  'fridge',  4,  1,  2,  0,  11),

    // ── Freezer — Meat ────────────────────────────────────────────────────────
    s('🥩', 'Ribeye Steaks',             '2',   'ct',     'freezer', 60, 28,  0, 34, 410),
    s('🥩', 'Ground Turkey',             '2',   'lbs',    'freezer', 90, 22,  0,  8, 170),
    s('🌭', 'Italian Sausage Links',     '5',   'ct',     'freezer', 60, 14,  2, 22, 260),
    s('🥩', 'Turkey Meatballs',          '32',  'oz',     'freezer', 90, 14,  9, 10, 180),
    // ── Freezer — Poultry ─────────────────────────────────────────────────────
    s('🍗', 'Frozen Chicken Thighs',     '4',   'lbs',    'freezer', 90, 27,  0, 13, 209),
    s('🍗', 'Chicken Nuggets',           '32',  'oz',     'freezer', 45, 12, 17,  9, 200),
    // ── Freezer — Fish & Seafood ──────────────────────────────────────────────
    s('🍤', 'Frozen Shrimp Large',       '2',   'lbs',    'freezer', 75, 20,  0,  2,  99),
    s('🐟', 'Tilapia Fillets',           '4',   'ct',     'freezer', 120, 23, 0,  2, 110),
    s('🐟', 'Wild Caught Cod Portions',  '4',   'ct',     'freezer', 90, 19,  0,  1,  82),
    s('🐟', 'King Salmon Portions',      '4',   'ct',     'freezer', 120, 25, 0, 12, 208),
    // ── Freezer — Vegetables ──────────────────────────────────────────────────
    s('🌽', 'Frozen Sweet Corn',         '12',  'oz',     'freezer', 180,  3, 19,  1,  90),
    s('🥦', 'Frozen Broccoli',           '12',  'oz',     'freezer', 200,  3,  7,  0,  35),
    s('🫛', 'Frozen Edamame',            '16',  'oz',     'freezer', 150, 11,  9,  5, 122),
    s('🥕', 'Frozen Mixed Vegetables',   '16',  'oz',     'freezer', 240,  2, 11,  0,  50),
    s('🥬', 'Frozen Chopped Spinach',    '10',  'oz',     'freezer', 180,  3,  3,  0,  23),
    s('🫛', 'Frozen Green Peas',         '16',  'oz',     'freezer', 180,  5, 14,  0,  81),
    // ── Freezer — Fruit ───────────────────────────────────────────────────────
    s('🫐', 'Frozen Mixed Berries',      '16',  'oz',     'freezer',  90,  1, 15,  0,  60),
    s('🥭', 'Frozen Mango Chunks',       '16',  'oz',     'freezer', 90,   1, 25,  0, 100),
    s('🍌', 'Frozen Bananas',            '4',   'ct',     'freezer', 90,   1, 27,  0, 105),
    // ── Freezer — Snacks & Sweets ─────────────────────────────────────────────
    s('🥣', 'Açaí Packs',               '4',   'ct',     'freezer',  90,  2, 18,  7, 150),
    s('🍦', 'Vanilla Ice Cream',         '1.5', 'qt',     'freezer',  60,  4, 28, 11, 210),
    s('🍭', 'Frozen Fruit Bars',         '6',   'ct',     'freezer',  90,  0, 16,  0,  60),
    // ── Freezer — Bread & Grains ──────────────────────────────────────────────
    s('🧇', 'Frozen Waffles',            '10',  'ct',     'freezer',  90,  3, 25,  4, 150),
    s('🍞', 'Sourdough Dinner Rolls',    '6',   'ct',     'freezer', 120,  4, 26,  1, 130),
    // ── Freezer — Meals (pre-packaged) ───────────────────────────────────────
    s('🍕', 'Frozen Margherita Pizza',   '1',   'ct',     'freezer',  45, 12, 46, 16, 370),
    s('🥟', 'Pork Dumplings',            '24',  'ct',     'freezer', 120,  9, 23,  8, 200),
    s('🌯', 'Frozen Breakfast Burritos', '4',   'ct',     'freezer',  90, 16, 36, 12, 310),
    s('🥧', 'Frozen Chicken Pot Pie',    '1',   'ct',     'freezer',  60, 12, 38, 22, 390),

    // ── Pantry — Bread & Grains ───────────────────────────────────────────────
    s('🍚', 'Jasmine Rice',              '5',   'lbs',    'pantry', 365,  4, 44,  0, 200),
    s('🍚', 'Brown Rice',                '2',   'lbs',    'pantry', 365,  3, 45,  1, 216),
    s('🍝', 'Penne Pasta',               '16',  'oz',     'pantry', 540,  7, 43,  1, 200),
    s('🍝', 'Spaghetti',                 '16',  'oz',     'pantry', 540,  7, 43,  1, 200),
    s('🌾', 'Rolled Oats',               '42',  'oz',     'pantry', 365,  5, 27,  3, 150),
    s('🍚', 'Quinoa',                    '16',  'oz',     'pantry', 365,  8, 39,  4, 222),
    s('🌾', 'Farro',                     '16',  'oz',     'pantry', 365,  6, 39,  1, 200),
    s('🌾', 'All-Purpose Flour',         '5',   'lbs',    'pantry', 365,  3, 23,  0, 100),
    s('🌾', 'Bread Flour',               '5',   'lbs',    'pantry', 365,  4, 22,  1, 100),
    s('🥣', 'Granola',                   '12',  'oz',     'pantry', 180,  4, 32,  7, 200),
    s('🥣', 'Corn Flakes Cereal',        '18',  'oz',     'pantry', 270,  2, 24,  0, 100),
    s('🍞', 'Sourdough Bread',           '1',   'loaf',   'pantry',  4,   4, 24,  1, 120),
    s('🫓', 'Corn Tortillas',            '30',  'ct',     'pantry', 30,   1, 11,  1,  50),
    s('🍚', 'Panko Breadcrumbs',         '8',   'oz',     'pantry', 365,  4, 22,  1, 110),
    s('🍜', 'Ramen Noodles',             '4',   'ct',     'pantry', 365,  4, 52,  7, 380),
    // ── Pantry — Canned & Jarred ──────────────────────────────────────────────
    s('🫘', 'Black Beans Can',           '15',  'oz',     'pantry', 730,  7, 20,  0, 110),
    s('🫘', 'Chickpeas Can',             '15',  'oz',     'pantry', 730,  7, 27,  2, 170),
    s('🫘', 'Kidney Beans Can',          '15',  'oz',     'pantry', 730,  8, 20,  0, 110),
    s('🫘', 'Red Lentils',               '16',  'oz',     'pantry', 365,  9, 20,  0, 116),
    s('🍅', 'Crushed Tomatoes Can',      '28',  'oz',     'pantry', 540,  2,  6,  0,  35),
    s('🍅', 'Diced Tomatoes Can',        '14.5','oz',     'pantry', 540,  1,  5,  0,  25),
    s('🍅', 'Tomato Paste',              '6',   'oz',     'pantry', 365,  2, 10,  0,  50),
    s('🐟', 'Tuna Can in Water',         '5',   'oz',     'pantry', 365, 22,  0,  1, 100),
    s('🐟', 'Canned Salmon',             '14.5','oz',     'pantry', 365, 25,  0,  7, 170),
    s('🥫', 'Coconut Milk Can',          '13.5','oz',     'pantry', 365,  1,  2, 14, 138),
    s('🫙', 'Chicken Broth',             '32',  'oz',     'pantry', 180,  1,  1,  0,  10),
    s('🫙', 'Vegetable Broth',           '32',  'oz',     'pantry', 365,  0,  2,  0,  10),
    s('🫒', 'Kalamata Olives Jar',       '6',   'oz',     'pantry', 365,  0,  2, 10,  90),
    s('🫙', 'Roasted Red Peppers Jar',   '12',  'oz',     'pantry', 365,  1,  4,  0,  25),
    s('🥫', 'Artichoke Hearts Can',      '14',  'oz',     'pantry', 540,  4, 10,  0,  60),
    s('🎃', 'Canned Pumpkin',            '15',  'oz',     'pantry', 730,  1,  7,  0,  35),
    // ── Pantry — Legumes & Beans (dry) ────────────────────────────────────────
    s('🫘', 'Dry Pinto Beans',           '16',  'oz',     'pantry', 730,  8, 22,  0, 122),
    s('🫘', 'Green Lentils',             '16',  'oz',     'pantry', 730,  9, 20,  0, 116),
    // ── Pantry — Nuts & Seeds ─────────────────────────────────────────────────
    s('🌰', 'Raw Almonds',               '16',  'oz',     'pantry', 365,  6,  6, 14, 164),
    s('🥜', 'Walnut Halves',             '12',  'oz',     'pantry', 180,  4,  4, 18, 185),
    s('🥜', 'Roasted Cashews',           '8',   'oz',     'pantry', 180,  5,  9, 12, 157),
    s('🥜', 'Natural Peanut Butter',     '16',  'oz',     'pantry', 180,  8,  7, 16, 190),
    s('🥜', 'Sunflower Seeds',           '8',   'oz',     'pantry', 365,  6,  5, 14, 164),
    s('🫙', 'Chia Seeds',                '12',  'oz',     'pantry', 365,  5, 12, 10, 138),
    s('🫙', 'Tahini',                    '16',  'oz',     'pantry', 180,  5,  5, 15, 178),
    // ── Pantry — Condiments & Sauces ─────────────────────────────────────────
    s('🫒', 'Extra Virgin Olive Oil',    '16.9','oz',     'pantry', 365,  0,  0, 14, 120),
    s('🫙', 'Soy Sauce',                 '10',  'oz',     'pantry', 365,  1,  1,  0,  10),
    s('🌶️','Sriracha Hot Sauce',        '17',  'oz',     'pantry', 365,  0,  1,  0,   5),
    s('🍎', 'Apple Cider Vinegar',       '16',  'oz',     'pantry', 365,  0,  0,  0,   3),
    s('🫙', 'Balsamic Vinegar',          '16',  'oz',     'pantry', 365,  0,  3,  0,  14),
    s('🫙', 'Fish Sauce',                '6.76','oz',     'pantry', 365,  1,  1,  0,  10),
    s('🫙', 'Worcestershire Sauce',      '10',  'oz',     'pantry', 365,  0,  1,  0,   5),
    s('🫙', 'Ketchup',                   '20',  'oz',     'pantry', 365,  0,  5,  0,  20),
    s('🍯', 'Maple Syrup',               '12',  'oz',     'pantry', 730,  0, 13,  0,  52),
    s('🍯', 'Raw Honey',                 '12',  'oz',     'pantry', 1825, 0, 17,  0,  60),
    s('🫙', 'Teriyaki Sauce',            '12',  'oz',     'pantry', 365,  1,  8,  0,  40),
    s('🫙', 'BBQ Sauce',                 '18',  'oz',     'pantry', 365,  0, 12,  0,  50),
    s('🌶️','Tabasco Hot Sauce',         '5',   'oz',     'pantry', 730,  0,  0,  0,   0),
    // ── Pantry — Baking ───────────────────────────────────────────────────────
    s('🍬', 'Granulated Sugar',          '4',   'lbs',    'pantry', 1825, 0, 25,  0, 100),
    s('🍬', 'Dark Brown Sugar',          '2',   'lbs',    'pantry', 1825, 0, 27,  0, 106),
    s('🌾', 'Cornstarch',                '16',  'oz',     'pantry', 1825, 0, 30,  0, 120),
    s('🫙', 'Baking Powder',             '8.1', 'oz',     'pantry', 730,  0,  1,  0,   2),
    s('🫙', 'Baking Soda',               '16',  'oz',     'pantry', 1825, 0,  0,  0,   0),
    s('🫙', 'Vanilla Extract',           '4',   'oz',     'pantry', 1825, 0,  1,  0,  12),
    s('🍫', 'Cocoa Powder',              '8',   'oz',     'pantry', 365,  2,  3,  1,  20),
    s('🍫', 'Chocolate Chips',           '12',  'oz',     'pantry', 365,  2, 18,  9, 140),
    s('🍫', 'Dark Chocolate 70%',        '3.5', 'oz',     'pantry',  90,  3, 20, 18, 250),
    s('🫙', 'Active Dry Yeast',          '4',   'oz',     'pantry', 180,  8,  7,  1,  60),
    // ── Pantry — Herbs & Spices ───────────────────────────────────────────────
    s('🧂', 'Kosher Salt',               '26',  'oz',     'pantry', 1825, 0,  0,  0,   0),
    s('🌿', 'Black Pepper Grinder',      '2',   'oz',     'pantry', 365,  0,  1,  0,   6),
    s('🌿', 'Ground Cumin',              '2',   'oz',     'pantry', 365,  0,  1,  0,   8),
    s('🌿', 'Smoked Paprika',            '2',   'oz',     'pantry', 365,  0,  2,  0,  10),
    s('🌿', 'Ground Cinnamon',           '2',   'oz',     'pantry', 365,  0,  2,  0,   8),
    s('🌿', 'Ground Turmeric',           '2',   'oz',     'pantry', 365,  0,  2,  0,   8),
    s('🌿', 'Garlic Powder',             '3',   'oz',     'pantry', 365,  1,  3,  0,  16),
    s('🌿', 'Onion Powder',              '2.5', 'oz',     'pantry', 365,  0,  3,  0,  14),
    s('🌿', 'Italian Seasoning',         '2',   'oz',     'pantry', 365,  0,  2,  0,  10),
    s('🌶️','Cayenne Pepper',            '2',   'oz',     'pantry', 365,  0,  1,  0,   6),
    s('🌶️','Red Pepper Flakes',         '2',   'oz',     'pantry', 365,  0,  1,  0,   6),
    s('🌿', 'Dried Oregano',             '0.75','oz',     'pantry', 365,  0,  2,  0,   8),
    s('🌿', 'Dried Thyme',               '0.75','oz',     'pantry', 365,  0,  2,  0,   8),
    s('🌿', 'Bay Leaves',                '0.5', 'oz',     'pantry', 730,  0,  1,  0,   4),
    s('🌿', 'Curry Powder',              '2',   'oz',     'pantry', 365,  0,  2,  0,  10),
    // ── Pantry — Snacks & Sweets ──────────────────────────────────────────────
    s('🌽', 'Popcorn Kernels',           '32',  'oz',     'pantry', 365,  3, 28,  4, 140),
    s('🥜', 'Granola Bars',              '6',   'ct',     'pantry',  30,  3, 29,  7, 190),
    s('💪', 'Protein Bars',              '12',  'ct',     'pantry',  60, 20, 22,  8, 210),
    s('🍘', 'Rice Cakes',                '4.5', 'oz',     'pantry', 90,   1, 14,  0,  60),
    s('🌮', 'Tortilla Chips',            '10',  'oz',     'pantry',  30,  2, 20,  7, 140),
    s('🥜', 'Trail Mix',                 '16',  'oz',     'pantry',  30,  5, 21, 12, 200),
    s('🥨', 'Pretzels',                  '16',  'oz',     'pantry',  60,  3, 22,  1, 110),
    // ── Pantry — Drinks ───────────────────────────────────────────────────────
    s('☕', 'Ground Coffee',              '12',  'oz',     'pantry', 180,  0,  0,  0,   0),
    s('🍵', 'Green Tea Bags',             '20',  'ct',     'pantry', 365,  0,  0,  0,   0),
    s('🍵', 'Chamomile Tea Bags',         '20',  'ct',     'pantry', 365,  0,  0,  0,   0),
    s('🧃', 'Sparkling Water Cases',      '12',  'ct',     'pantry', 365,  0,  0,  0,   0),
  ].map((item, i) => ({ ...item, id: i + 1 }));
}

// A sample item always has id N (1-based) and the sample name at position N.
let seedNamesCache: string[] | null = null;
// Combine this phone's list with what the server has. My items: keep local ones
// (they may not be synced yet) and take the server copy when it's newer. Partner
// items: the server is the truth, so ones they removed don't come back. If one of
// my items has the same id as a partner's, mine gets a new id (the old row is
// removed on the next push).
function mergeWithServer(local: any[], remote: any[], me: string): any[] {
  const mineOf = (i: any) => !i.ownerId || i.ownerId === me;
  const merged: any[] = local.filter(mineOf);
  for (const r of remote) {
    const key = itemKey(r, me);
    const idx = merged.findIndex(l => itemKey(l, me) === key);
    if (idx === -1) merged.push(r);
    else if (r.addedAt >= merged[idx].addedAt) merged[idx] = { ...r, ownerId: mineOf(r) ? undefined : r.ownerId };
  }
  const partnerIds = new Set(merged.filter(i => !mineOf(i)).map(i => i.id));
  return merged.map(i => {
    if (!mineOf(i)) return i;
    const out = { ...i, ownerId: undefined };
    if (partnerIds.has(i.id)) out.id = newItemId();
    return out;
  });
}

function isSeedItem(item: { id: number; baseName?: string; name?: string }): boolean {
  if (!seedNamesCache) seedNamesCache = makeSeedItems().map(i => i.baseName);
  const name = item.baseName || item.name;
  return item.id >= 1 && item.id <= seedNamesCache.length && seedNamesCache[item.id - 1] === name;
}

export default function FridgeScreen() {
  const router = useRouter();
  const { colors, isDark, toggleTheme, listDensity } = useTheme();
  const insets = useSafeAreaInsets();
  const badgeSoft = isDark ? BADGE_SOFT_DARK : BADGE_SOFT_LIGHT;
  const iconBg: Record<Badge, string> = isDark
    ? { red: 'rgba(245,90,90,0.2)', amber: 'rgba(245,180,60,0.2)', green: 'rgba(93,202,165,0.2)', blue: 'rgba(100,160,255,0.2)', black: '#2C2C2E' }
    : { red: '#FCEBEB', amber: '#FFF8E6', green: '#E1F5EE', blue: '#E6F1FB', black: '#2C2C2E' };
  const { signOut, user } = useAuth();
  const { menuBtn, drawerEl } = useAppDrawer();
  const tabSpace = useTabBarSpace(); // room for the floating bottom bar
  const { isPremium, isAnnual, isHouseholdJoiner, showPaywall } = useSubscription();
  const styles = useMemo(() => createStyles(colors, listDensity === 'compact', isDark), [colors, listDensity, isDark]);
  const [items, setItems]               = useState<Item[]>([]);
  const [expanded, setExpanded]         = useState<number | null>(null);
  const [activeTab, setActiveTab]       = useState<TabView>('all');
  const [closedSections, setClosedSections] = useState<Set<string>>(new Set()); // categories start open
  const [swipedId, setSwipedId]         = useState<number | null>(null);
  const lastSwipe = useRef(0);
  const [showAdd, setShowAdd]           = useState(false);
  const [editItem, setEditItem]         = useState<Item | null>(null);
  const [form, setForm]                 = useState(emptyForm());
  const [formErrors, setFormErrors]     = useState<Record<string, string>>({});
  // Unit the user already saw the "doesn't usually fit" note for; saving again keeps it
  const [unitNudgedFor, setUnitNudgedFor] = useState<string | null>(null);
  const [showFormMore, setShowFormMore]   = useState(false); // category, serving size, nutrition
  const [showCalendar, setShowCalendar]   = useState(false);
  const [openPill, setOpenPill]           = useState<'amount' | 'where' | 'date' | null>(null);
  // Smart defaults: the values Go Good filled in itself, so it can keep them up to
  // date as the name changes, and never overwrite something the person chose.
  const autoFillRef   = useRef<{ expiry: string; unit: string }>({ expiry: '', unit: '' });
  const locTouchedRef = useRef(false);
  // Update a form field and clear its error as soon as the user types in it.
  const setField = (key: string, value: string) => {
    setForm(f => ({ ...f, [key]: value }));
    if (formErrors[key]) setFormErrors(e => { const n = { ...e }; delete n[key]; return n; });
  };
  // Also clear errors when a scan (barcode/label/receipt) fills a field in.
  useEffect(() => {
    setFormErrors(e => {
      const keys = Object.keys(e).filter(k => !((form as any)[k] ?? '').toString().trim());
      return keys.length === Object.keys(e).length ? e : Object.fromEntries(keys.map(k => [k, e[k]]));
    });
  }, [form]);
  // Fill in where it's kept and its unit from the name. The "good until" date is
  // never guessed: the person sets it (or reads it off the package).
  useEffect(() => {
    if (!showAdd || editItem) return;
    const name = (form.name || '').trim();
    if (name.length < 2) return;
    const fc   = form.foodCategory || getFoodCategory(name);
    const loc  = locTouchedRef.current ? form.category : suggestLocation(name, fc);
    const auto = autoFillRef.current;
    const unitIsAuto = !form.unit || form.unit === auto.unit;
    const nextUnit   = unitIsAuto ? suggestUnit(name, fc) : form.unit;
    if (unitIsAuto) auto.unit = nextUnit;
    if (nextUnit === form.unit && loc === form.category) return;
    setForm(f => ({ ...f, category: loc, unit: nextUnit }));
  }, [showAdd, editItem, form.name, form.category, form.foodCategory, form.unit]);
  const expirySuggested = false;

  const [nextId, setNextId]             = useState(100);
  const [sortBy, setSortBy]             = useState<SortBy>('date');
  const [scanning, setScanning]         = useState(false);
  const [searchQuery, setSearchQuery]   = useState('');
  const [showSortFilter, setShowSortFilter]         = useState(false);
  // Which Sort & Filter sections are open — all collapsed each time the sheet opens.
  const [openSf, setOpenSf] = useState<Set<string>>(new Set());
  useEffect(() => { if (showSortFilter) setOpenSf(new Set()); }, [showSortFilter]);
  const [showExpiringDetail, setShowExpiringDetail] = useState(false);
  const [filterFoodCats, setFilterFoodCats]         = useState<string[]>([]);
  const [filterExpiry, setFilterExpiry]             = useState<string[]>([]);
  const [filterNutrition, setFilterNutrition]       = useState<string[]>([]);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [barcodeScanned, setBarcodeScanned]         = useState(false);
  const [scanningReceipt, setScanningReceipt]       = useState(false);
  const scanAbortRef = useRef<AbortController | null>(null);
  const [scanMode, setScanMode] = useState<'receipt' | 'photo' | 'labels'>('receipt');
  const [scanningLabel,   setScanningLabel]         = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [showSuccess, setShowSuccess]               = useState(false);
  const [showSaveConfirm, setShowSaveConfirm]       = useState(false);
  const [lastSaved, setLastSaved]                   = useState<Item | null>(null);
  const [itemHistory, setItemHistory]               = useState<HistoryItem[]>([]);
  const [barcodeProcessing, setBarcodeProcessing]   = useState(false);
  const [useModalItem, setUseModalItem]             = useState<Item | null>(null);
  const [useAmount, setUseAmount]                   = useState('');
  const [scannedName, setScannedName]               = useState('');
  const [scannedEmoji, setScannedEmoji]             = useState('🔍');
  const [scanSuccess, setScanSuccess]               = useState<boolean | null>(null);

  const listFade    = useRef(new Animated.Value(1)).current;
  const listSlide   = useRef(new Animated.Value(0)).current;
  const scanPulse   = useRef(new Animated.Value(1)).current;
  const beamAnim    = useRef(new Animated.Value(0)).current;
  const successAnim = useRef(new Animated.Value(0)).current;
  const removeAnims = useRef<Map<number, { x: Animated.Value; op: Animated.Value }>>(new Map());
  const screenFade     = useRef(new Animated.Value(0)).current;
  const screenSlide    = useRef(new Animated.Value(24)).current;
  const heroScale      = useRef(new Animated.Value(0.94)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const contentSlide   = useRef(new Animated.Value(15)).current;
  const barcodeLockRef = useRef(false);
  const [blastVisible, setBlastVisible] = useState(false);
  const [badVisible,   setBadVisible]   = useState(false);
  const [toastMsg, setToastMsg]         = useState('');
  const [toastBad, setToastBad]         = useState(false);
  const toastAnim = useRef(new Animated.Value(0)).current;
  // The last item marked used, while its Undo bar is showing
  const [undo, setUndo] = useState<{ item: Item; index: number; loggedAt: string } | null>(null);
  const undoShowing = !!undo;
  const usingIds = useRef<Set<number>>(new Set());               // being marked used right now
  const reportQueue = useRef<Promise<unknown>>(Promise.resolve()); // food report writes, one at a time

  const [stats, setStats] = useState({ goneGood: 0, goneBad: 0, totalAdded: 0 });
  const [householdId,   setHouseholdId]   = useState<string | null>(null);
  const [householdName, setHouseholdName] = useState<string | null>(null);
  const loadedHouseholdIdRef = useRef<string | null | undefined>(undefined);

  // True once the first load (local + Supabase merge) has finished. Until then we must
  // NOT save or sync the item list — the initial empty list would wipe the user's
  // saved items in Supabase.
  const hydratedRef = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  // "Snap your food" card for new accounts. welcomeSnapFree = this free account still
  // has its one free photo scan (null = not known yet). Dismissed per account.
  const [welcomeSnapFree, setWelcomeSnapFree] = useState<boolean | null>(null);
  const [snapCardDismissed, setSnapCardDismissed] = useState(true);

  useEffect(() => {
    // New sign-in (or first load): hide the list/empty message until this user's items load.
    hydratedRef.current = false;
    setHydrated(false);
    const loadItems = async () => {
      // 1. Load from AsyncStorage immediately (fast, offline-safe)
      const val = await AsyncStorage.getItem('gogood_items');
      let localItems: any[] = [];
      if (val) {
        const parsed = JSON.parse(val);
        const migrated = parsed.map((i: any, idx: number) => ({
          ...i,
          id: i.id || (200 + idx),
          baseName: i.baseName || i.name || '',
          batch: i.batch || 1,
          addedAt: i.addedAt || Date.now(),
        }));
        const seen = new Set();
        localItems = migrated.map((i: any, idx: number) => {
          if (seen.has(i.id)) return { ...i, id: 1000 + idx };
          seen.add(i.id);
          return i;
        });
        setItems(localItems);
        const maxId = Math.max(...localItems.map((i: any) => i.id), 99);
        setNextId(maxId + 1);
      }

      // 2. Pull from Supabase and merge (remote wins for newer items)
      let remote: any[] | null = null;
      let merged: any[] = localItems;
      if (user?.id) {
        const [hhId, hhName, hhRole] = await Promise.all([
          AsyncStorage.getItem(HOUSEHOLD_KEY),
          AsyncStorage.getItem(HOUSEHOLD_NAME_KEY),
          AsyncStorage.getItem(HOUSEHOLD_ROLE_KEY),
        ]);
        setHouseholdId(hhId);
        setHouseholdName(hhName);
        loadedHouseholdIdRef.current = hhId;
        remote = await pullItems(user.id, hhId ?? undefined);
        if (remote) {
          // Someone who joined a household leaves their sample items behind
          // (removed here, then from the server on the next push).
          const me = user.id;
          const dropSamples = !!hhId && hhRole === 'member';
          const keep = (i: any) => !(dropSamples && (!i.ownerId || i.ownerId === me) && isSampleItem(i));
          merged = mergeWithServer(localItems.filter(keep), remote.filter(keep), me);
        }
      }

      // 3. The app no longer adds sample items. Remove any this account still has
      //    (the next sync deletes them from the server too). Partner items are left alone.
      {
        const me = user?.id;
        merged = merged.filter((i: any) => !((!i.ownerId || i.ownerId === me) && (isSeedItem(i) || isSampleItem(i))));
      }

      setItems([...merged]); // new array so the save/sync/sweep effects always run once
      setNextId(Math.max(...merged.map((i: any) => i.id), 99) + 1);
      AsyncStorage.setItem('gogood_items', JSON.stringify(merged));
      hydratedRef.current = true;
      setHydrated(true);
    };
    loadItems();
    // Categories are open unless the user closed them; the closed ones are remembered.
    AsyncStorage.getItem('gogood_closed_sections').then(sv => {
      if (sv) setClosedSections(new Set(JSON.parse(sv) as string[]));
    });
  }, [user?.id]);

  // Save + sync item changes. Skipped until the first load finishes, and the Supabase
  // sync is debounced so rapid taps (+/−, sweeps) send one update instead of dozens.
  useEffect(() => {
    if (!hydratedRef.current) return;
    AsyncStorage.setItem('gogood_items', JSON.stringify(items));
    if (!user?.id) return;
    // While Undo is showing, the server keeps the used item. Once it's deleted there,
    // a partner's item can't be put back.
    if (undoShowing) return;
    const t = setTimeout(() => {
      AsyncStorage.getItem(HOUSEHOLD_KEY).then(hhId => {
        pushItems(items, user.id!, hhId ?? undefined, { deletePartnerItems: true });
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [items, undoShowing]);

  // Undo goes away after a few seconds, or when leaving the screen or the app
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    const sub = AppState.addEventListener('change', st => { if (st !== 'active') setUndo(null); });
    return () => { clearTimeout(t); sub.remove(); };
  }, [undo]);
  useFocusEffect(useCallback(() => () => { setUndo(null); setSwipedId(null); }, []));

  useEffect(() => {
    if (!householdId) return;
    const me = user?.id ?? '';
    const ch = subscribeToHouseholdItems(
      householdId,
      row => {
        markSynced(row, me);
        const item = fromRow(row) as unknown as Item;
        const key = itemKey(item, me);
        setItems(prev => prev.some(i => itemKey(i, me) === key) ? prev : [...prev, item]);
      },
      row => {
        markSynced(row, me);
        const item = fromRow(row) as unknown as Item;
        const key = itemKey(item, me);
        setItems(prev => prev.map(i => itemKey(i, me) === key ? item : i));
      },
      (id, ownerId) => {
        forgetSynced(id, ownerId);
        const key = `${ownerId}:${id}`;
        setItems(prev => prev.filter(i => itemKey(i, me) !== key));
      },
    );
    return () => { supabase.removeChannel(ch); };
  }, [householdId]);

  useEffect(() => {
    AsyncStorage.getItem('gogood_stats').then(v => { if (v) setStats(JSON.parse(v)); });
  }, []);

  // ── Auto "gone bad" ─────────────────────────────────────────────────────────
  // Items past their expiry date are moved out of the inventory and into the
  // food report's gone-bad history. Re-checks when the app comes back to the
  // foreground and once a minute (so it flips over at midnight while open).
  const [clockTick, setClockTick] = useState(0);
  const [activeTick, setActiveTick] = useState(0); // bumps each time the app comes to the foreground
  useEffect(() => {
    const appSub = AppState.addEventListener('change', s => {
      if (s === 'active') { setClockTick(t => t + 1); setActiveTick(t => t + 1); }
    });
    const timer = setInterval(() => setClockTick(t => t + 1), 60_000);
    return () => { appSub.remove(); clearInterval(timer); };
  }, []);

  // ── "Here's what you missed" ────────────────────────────────────────────────
  // On open, at most once a day, summarize what happened since the last summary —
  // but only if there's something worth telling the user.
  const [missedSummary, setMissedSummary] = useState<null | {
    goneBad: string[]; usedCount: number; expiring: Item[];
  }>(null);
  const [missedOpen, setMissedOpen] = useState(false); // separate so the content stays put while the sheet slides away
  useEffect(() => {
    if (!hydrated) return;
    // Small delay so the automatic gone-bad sweep has logged anything new first.
    const t = setTimeout(async () => {
      const now = Date.now();
      const last = Number(await AsyncStorage.getItem('gogood_last_summary_at')) || 0;
      if (!last) { await AsyncStorage.setItem('gogood_last_summary_at', String(now)); return; } // first run
      if (now - last < 20 * 3600_000) return;

      const [badRaw, goodRaw] = await Promise.all([
        AsyncStorage.getItem('gogood_gone_bad'), AsyncStorage.getItem('gogood_gone_good'),
      ]);
      const since = (e: any) => new Date(e.date).getTime() > last;
      const goneBadList: any[] = (badRaw ? JSON.parse(badRaw) : []).filter(since);
      const usedCount = (goodRaw ? JSON.parse(goodRaw) : []).filter(since).length;
      const expiring = items
        .filter(i => { const d = getDaysLeft(i.expiryDate); return d >= 0 && d <= 3; })
        .sort((a, b) => getDaysLeft(a.expiryDate) - getDaysLeft(b.expiryDate));

      if (goneBadList.length === 0 && usedCount === 0 && expiring.length === 0) return;
      await AsyncStorage.setItem('gogood_last_summary_at', String(now));
      setMissedSummary({ goneBad: goneBadList.map(e => e.name), usedCount, expiring });
      setMissedOpen(true);
    }, 2500);
    return () => clearTimeout(t);
  }, [hydrated, activeTick]);

  useEffect(() => {
    if (!hydratedRef.current) return; // wait until local + Supabase items are merged
    // In a household, only sweep this user's own items — housemates' devices handle theirs.
    const expired = items.filter(i =>
      i.expiryDate && getDaysLeft(i.expiryDate) < 0 &&
      (!(i as any).ownerId || (i as any).ownerId === user?.id),
    );
    if (expired.length === 0) return;
    const ids = new Set(expired.map(i => i.id));
    setItems(prev => prev.filter(i => !ids.has(i.id)));
    if (expanded !== null && ids.has(expanded)) setExpanded(null);

    AsyncStorage.getItem('gogood_gone_bad').then(val => {
      const prev: any[] = val ? JSON.parse(val) : [];
      // Skip anything already logged (e.g. re-added by a sync before its delete landed)
      const fresh = expired.filter(i => !prev.some(p => p.id === i.id && p.expiryDate === i.expiryDate));
      if (fresh.length === 0) return;
      const now = new Date().toISOString();
      const entries = fresh.map(i => ({
        id: i.id, name: i.baseName, icon: i.icon, date: now, expiryDate: i.expiryDate,
        category: resolveCategory(i), storageLocation: i.category, daysLeft: getDaysLeft(i.expiryDate), auto: true,
      }));
      AsyncStorage.setItem('gogood_gone_bad', JSON.stringify([...entries, ...prev]));
      setStats(s => {
        const u = { ...s, goneBad: s.goneBad + fresh.length };
        AsyncStorage.setItem('gogood_stats', JSON.stringify(u));
        return u;
      });
      showToast(`${fresh.length} item${fresh.length === 1 ? ' has' : 's have'} gone bad — moved to your food report`, true);
    });
  }, [items, clockTick]);

  // Tapping a "gone bad" or "expiring soon" notification opens Expiring Soon so the user can act
  // on what's next. Also handles the app being launched from the notification.
  useEffect(() => {
    const handle = async (resp: Notifications.NotificationResponse | null) => {
      const type = (resp?.notification.request.content.data as any)?.type;
      if (!resp || (type !== 'gone_bad' && type !== 'expiry')) return;
      const id = resp.notification.request.identifier;
      if ((await AsyncStorage.getItem('gogood_last_notif_handled')) === id) return;
      await AsyncStorage.setItem('gogood_last_notif_handled', id);
      router.navigate('/(tabs)' as any);
      setTimeout(() => setShowExpiringDetail(true), 400);
    };
    Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);

  // Keep scheduled notifications in sync with item list
  useEffect(() => {
    // Runs even when the list is empty so stale "gone bad" alerts get cancelled.
    // Waits for the first load, and is debounced so a burst of changes reschedules once.
    if (!hydratedRef.current) return;
    const t = setTimeout(() => {
      AsyncStorage.getItem('gogood_notifs').then(v => {
        const enabled = v ? JSON.parse(v).expiry !== false : true;
        rescheduleExpiryNotifications(items, enabled);
      });
    }, 2000);
    return () => clearTimeout(t);
  }, [items]);

  useEffect(() => {
    if (scanning) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanPulse, { toValue: 0.35, duration: 560, useNativeDriver: true }),
          Animated.timing(scanPulse, { toValue: 1,    duration: 560, useNativeDriver: true }),
        ])
      ).start();
    } else {
      scanPulse.stopAnimation();
      Animated.timing(scanPulse, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    }
  }, [scanning]);

  useEffect(() => {
    if (showBarcodeScanner) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(beamAnim, { toValue: 1, duration: 1700, useNativeDriver: true }),
          Animated.timing(beamAnim, { toValue: 0, duration: 1700, useNativeDriver: true }),
        ])
      ).start();
    } else {
      beamAnim.stopAnimation();
      beamAnim.setValue(0);
      setBarcodeProcessing(false);
    }
  }, [showBarcodeScanner]);

  useFocusEffect(useCallback(() => {
    // Refresh household state in case user just joined/left from the Household tab.
    // Atomic read + re-pull items if membership changed.
    Promise.all([
      AsyncStorage.getItem(HOUSEHOLD_KEY),
      AsyncStorage.getItem(HOUSEHOLD_NAME_KEY),
    ]).then(([id, name]) => {
      setHouseholdId(id);
      setHouseholdName(name);
      if (id !== loadedHouseholdIdRef.current && user?.id) {
        const me = user.id;
        loadedHouseholdIdRef.current = id;
        resetPartnerTracking();
        Promise.all([pullItems(me, id ?? undefined), AsyncStorage.getItem(HOUSEHOLD_ROLE_KEY)]).then(([remote, role]) => {
          if (!remote) return;
          const dropSamples = !!id && role === 'member';
          const isMine = (i: any) => !i.ownerId || i.ownerId === me;
          const keep = (i: any) => !(dropSamples && isMine(i) && isSampleItem(i));
          setItems(prev => {
            // Keep my own items; partner items come from the server. Someone joining
            // leaves their sample items behind so the shared pantry isn't doubled up.
            const mine = (prev as any[]).filter(i => isMine(i) && keep(i));
            const next = mergeWithServer(mine, remote.filter(keep), me) as Item[];
            AsyncStorage.setItem('gogood_items', JSON.stringify(next));
            return next;
          });
        });
      }
    });

    // "Snap your food": is the free snap still available, and was the card dismissed?
    if (user?.id) {
      supabase.rpc('welcome_snap_available').then(({ data, error }) => setWelcomeSnapFree(!error && data === true));
    }
    AsyncStorage.getItem(SNAP_CARD_DISMISSED_KEY).then(v => setSnapCardDismissed(v === '1'));

    // Re-read storage in case foodreport restored an item while this screen was backgrounded
    AsyncStorage.getItem('gogood_items').then(val => {
      if (val) {
        try {
          const parsed = JSON.parse(val);
          setItems(parsed.map((i: any, idx: number) => ({
            ...i,
            id: i.id || (200 + idx),
            baseName: i.baseName || i.name || '',
            batch: i.batch || 1,
            addedAt: i.addedAt || Date.now(),
          })));
        } catch {}
      }
    });
    screenFade.setValue(0);
    screenSlide.setValue(24);
    heroScale.setValue(0.94);
    contentOpacity.setValue(0);
    contentSlide.setValue(15);
    Animated.parallel([
      Animated.timing(screenFade,  { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.spring(screenSlide, { toValue: 0, damping: 24, stiffness: 200, useNativeDriver: true }),
      Animated.spring(heroScale,   { toValue: 1, damping: 16, stiffness: 200, useNativeDriver: true }),
    ]).start();
    setTimeout(() => {
      Animated.parallel([
        Animated.timing(contentOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(contentSlide,   { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: true }),
      ]).start();
    }, 100);
  }, []));

  const switchTab = (tab: TabView) => {
    if (tab === activeTab) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.parallel([
      Animated.timing(listFade,  { toValue: 0, duration: 110, useNativeDriver: true }),
      Animated.timing(listSlide, { toValue: 10, duration: 110, useNativeDriver: true }),
    ]).start(() => {
      // Fade back in only after the new tab has rendered (see effect below) — starting
      // it here could reveal the previous tab's content (e.g. its empty message) for a frame.
      pendingTabFadeIn.current = true;
      setActiveTab(tab);
      setExpanded(null);
      setSwipedId(null);
    });
  };

  const pendingTabFadeIn = useRef(false);
  useEffect(() => {
    if (!pendingTabFadeIn.current) return;
    pendingTabFadeIn.current = false;
    // Wait one frame so the new tab's list is on screen before it becomes visible.
    requestAnimationFrame(() => {
      listSlide.setValue(-10);
      Animated.parallel([
        Animated.timing(listFade,  { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(listSlide, { toValue: 0, damping: 22, stiffness: 280, useNativeDriver: true }),
      ]).start();
    });
  }, [activeTab]);

  const getRemoveAnim = (id: number) => {
    if (!removeAnims.current.has(id)) {
      removeAnims.current.set(id, { x: new Animated.Value(0), op: new Animated.Value(1) });
    }
    return removeAnims.current.get(id)!;
  };

  const animateRemove = (id: number, dir: 1 | -1, callback: () => void) => {
    const { x, op } = getRemoveAnim(id);
    Animated.parallel([
      Animated.timing(x,  { toValue: dir * 400, duration: 290, useNativeDriver: true }),
      Animated.timing(op, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => { removeAnims.current.delete(id); callback(); });
  };

  const triggerSuccess = () => {
    setShowSuccess(true);
    successAnim.setValue(0);
    Animated.sequence([
      Animated.spring(successAnim, { toValue: 1, damping: 13, stiffness: 220, useNativeDriver: true }),
      Animated.delay(700),
      Animated.timing(successAnim, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start(() => setShowSuccess(false));
  };

  const getFiltered = () => {
    let list = activeTab === 'all' ? [...items] : [...items.filter(i => i.category === activeTab)];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(i => i.baseName.toLowerCase().includes(q));
    }
    if (filterFoodCats.length > 0) {
      list = list.filter(i => filterFoodCats.includes(resolveCategory(i)));
    }
    if (filterExpiry.length > 0) {
      list = list.filter(i => {
        const d = getDaysLeft(i.expiryDate);
        if (filterExpiry.includes('expired') && d < 0) return true;
        if (filterExpiry.includes('today')   && d === 0) return true;
        if (filterExpiry.includes('soon')    && d >= 1 && d <= 3) return true;
        if (filterExpiry.includes('fresh')   && d > 3) return true;
        return false;
      });
    }
    if (filterNutrition.includes('highProtein')) list = list.filter(i => i.protein >= 15);
    if (filterNutrition.includes('lowCal'))      list = list.filter(i => i.cal > 0 && i.cal < 150);
    if (filterNutrition.includes('lowCarb'))     list = list.filter(i => i.carbs > 0 && i.carbs < 15);
    if (filterNutrition.includes('highFat'))     list = list.filter(i => i.fat >= 10);
    if (sortBy === 'expiry')      list.sort((a,b) => getDaysLeft(a.expiryDate) - getDaysLeft(b.expiryDate));
    if (sortBy === 'expiryAsc')   list.sort((a,b) => getDaysLeft(b.expiryDate) - getDaysLeft(a.expiryDate));
    if (sortBy === 'alpha')       list.sort((a,b) => (a.baseName||'').localeCompare(b.baseName||''));
    if (sortBy === 'alphaDesc')   list.sort((a,b) => (b.baseName||'').localeCompare(a.baseName||''));
    if (sortBy === 'protein')     list.sort((a,b) => b.protein - a.protein);
    if (sortBy === 'proteinAsc')  list.sort((a,b) => a.protein - b.protein);
    if (sortBy === 'cal')         list.sort((a,b) => b.cal - a.cal);
    if (sortBy === 'calAsc')      list.sort((a,b) => a.cal - b.cal);
    if (sortBy === 'qty')         list.sort((a,b) => b.qtyNum - a.qtyNum);
    if (sortBy === 'qtyAsc')      list.sort((a,b) => a.qtyNum - b.qtyNum);
    if (sortBy === 'recent')      list.sort((a,b) => b.addedAt - a.addedAt);
    if (sortBy === 'oldest')      list.sort((a,b) => a.addedAt - b.addedAt);
    if (sortBy === 'category')    list.sort((a,b) => getFoodCategory(a.baseName).localeCompare(getFoodCategory(b.baseName)));
    return list;
  };

  const filtered        = getFiltered();
  const allInTab        = activeTab === 'all' ? [...items] : items.filter(i => i.category === activeTab);
  // Expiring soon = still good but within 3 days. Expired items are moved to the
  // food report's "Gone bad" list automatically, so they never show here.
  const hasFilters      = filterFoodCats.length + filterExpiry.length + filterNutrition.length > 0;
  // By date (the default): what needs using first, then the rest in groups. Follows the
  // chosen tab, search and filters, and each item lands in exactly one place.
  const byDate          = sortBy === 'date' ? [...filtered].sort(soonestFirst) : [];
  const between         = (lo: number, hi: number) => byDate.filter(i => { const d = getDaysLeft(i.expiryDate); return d >= lo && d <= hi; });
  const useFirst        = between(0, 3);
  const dateGroups      = [
    { name: 'Past date',   items: between(-Infinity, -1) }, // a partner's; their phone moves it to gone bad
    { name: 'This week',   items: between(4, 7) },
    { name: 'Still fresh', items: between(8, Infinity) },
    { name: 'No date',     items: byDate.filter(i => isNaN(getDaysLeft(i.expiryDate))) },
  ].filter(g => g.items.length > 0);
  const allExpiringSoon = items.filter(i => { const d = getDaysLeft(i.expiryDate); return d >= 0 && d <= 3; });

  const availableFoodCats = [...new Set(allInTab.map(i => resolveCategory(i)))].sort();

  // Whether the list is rendered as flat (no category sections) — sections only exist in category sort with no filters
  const noSections = ['date', 'expiry', 'expiryAsc'].includes(sortBy)
    || filterFoodCats.length > 0 || filterExpiry.length > 0 || filterNutrition.length > 0
    || filtered.length === 0;
  const sectKeys = noSections
    ? []
    : [...new Set(filtered.map(i => `${activeTab}_${resolveCategory(i)}`))];

  const collapseAll = () => setClosedSections(prev => { const n = new Set(prev); sectKeys.forEach(k => n.add(k)); return n; });
  const expandAll   = () => setClosedSections(prev => { const n = new Set(prev); sectKeys.forEach(k => n.delete(k)); return n; });

  const goodBotMsg = () => {
    if (items.length === 0) return 'add items to get started';
    const urgentCount = items.filter(i => getDaysLeft(i.expiryDate) < 0).length;
    if (urgentCount > 0) return `${urgentCount} item${urgentCount > 1 ? 's' : ''} already expired. Rescue what you can.`;
    const allExpiring = items.filter(i => { const d = getDaysLeft(i.expiryDate); return d >= 0 && d <= 3; }).length;
    if (allExpiring >= 3) return `using ${allExpiring} expiring items`;
    if (allExpiring > 0) return `${allExpiring} item${allExpiring > 1 ? 's' : ''} expiring. Let's use them.`;
    return `you have ${items.length} item${items.length !== 1 ? 's' : ''} · want a recipe?`;
  };

  const showToast = (msg: string, bad = false) => {
    setToastMsg(msg); setToastBad(bad);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(1600),
      Animated.timing(toastAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  };

  const triggerBlast = (bad = false) => {
    if (bad) setBadVisible(true); else setBlastVisible(true);
  };

  const fmtQty = (n: number) => n % 1 === 0 ? String(n) : n.toFixed(1);

  // Record a partial use in the food report ("used 1 lb") and count it as a rescue.
  const logPortionUsed = (item: Item, amount: number) => {
    const portionStr = item.unit ? `${fmtQty(amount)} ${item.unit}` : fmtQty(amount);
    const entry = {
      id: item.id,
      name: item.baseName,
      icon: item.icon,
      date: new Date().toISOString(),
      expiryDate: item.expiryDate,
      category: resolveCategory(item),
      storageLocation: item.category,
      daysLeft: item.days,
      portion: portionStr,
    };
    editGoneGood(prev => [entry, ...prev]);
    updateStats('goneGood');
    return portionStr;
  };


  const handleUseAmount = () => {
    if (!useModalItem) return;
    const amount = parseFloat(useAmount);
    if (isNaN(amount) || amount <= 0) return;
    const remaining = useModalItem.qtyNum - amount;
    if (remaining <= 0) {
      setUseModalItem(null);
      setUseAmount('');
      goneGood(useModalItem);
    } else {
      setItems(prev => prev.map(i =>
        i.id === useModalItem.id
          ? { ...i, qtyNum: remaining, qty: `${fmtQty(remaining)} ${i.unit}`.trim() }
          : i
      ));
      // Log the partial use to gone-good history so it counts in the report
      const portionStr = logPortionUsed(useModalItem, amount);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      showToast(`${portionStr} used`);
      setUseModalItem(null);
      setUseAmount('');
    }
  };

  const updateStats = (key: 'goneGood' | 'goneBad' | 'totalAdded', by = 1) => {
    // Start from the saved totals: other screens (recipes, food report) change them too
    reportQueue.current = reportQueue.current.then(async () => {
      const raw = await AsyncStorage.getItem('gogood_stats');
      const saved = { goneGood: 0, goneBad: 0, totalAdded: 0, ...(raw ? JSON.parse(raw) : {}) };
      const next = { ...saved, [key]: Math.max(0, saved[key] + by) };
      await AsyncStorage.setItem('gogood_stats', JSON.stringify(next));
      setStats(next);
    }).catch(() => {});
  };

  const editGoneGood = (change: (prev: any[]) => any[]) => {
    reportQueue.current = reportQueue.current.then(async () => {
      const raw = await AsyncStorage.getItem('gogood_gone_good');
      await AsyncStorage.setItem('gogood_gone_good', JSON.stringify(change(raw ? JSON.parse(raw) : [])));
    }).catch(() => {});
  };

  // Mark an item used. `dir` is the way the card slides out: left after a swipe.
  const goneGood = (item: Item, dir: 1 | -1 = 1) => {
    if (usingIds.current.has(item.id)) return; // a double tap must not count twice
    usingIds.current.add(item.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const index    = items.findIndex(i => i.id === item.id);
    const loggedAt = new Date().toISOString();
    animateRemove(item.id, dir, () => {
      usingIds.current.delete(item.id);
      setItems(prev => prev.filter(i => i.id !== item.id));
      setExpanded(prev => prev === item.id ? null : prev);
      setSwipedId(prev => prev === item.id ? null : prev);
      const entry = { id: item.id, name: item.baseName, icon: item.icon, date: loggedAt, expiryDate: item.expiryDate, category: resolveCategory(item), storageLocation: item.category, daysLeft: item.days };
      editGoneGood(prev => [entry, ...prev]);
      updateStats('goneGood');
      setUndo({ item, index, loggedAt });
    });
    triggerBlast(false);
  };

  // Put the item back and take its entry and count out of the food report.
  const undoGoneGood = () => {
    if (!undo) return;
    const { item, index, loggedAt } = undo;
    const me = user?.id ?? '';
    Haptics.selectionAsync();
    animateSections();
    setItems(prev => {
      if (prev.some(i => itemKey(i, me) === itemKey(item, me))) return prev;
      const next = [...prev];
      next.splice(index < 0 ? next.length : index, 0, item);
      return next;
    });
    editGoneGood(prev => prev.filter(e => !(e.id === item.id && e.date === loggedAt)));
    updateStats('goneGood', -1);
    setUndo(null);
  };

  const removeItem = (id: number) => {
    setItems(prev => prev.filter(i => i.id !== id));
    if (expanded === id) setExpanded(null);
  };

  // Mark an item as gone bad: remove it and log it in the food report.
  const goneBad = (item: Item) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    animateRemove(item.id, -1, () => {
      setItems(prev => prev.filter(i => i.id !== item.id));
      if (expanded === item.id) setExpanded(null);
      AsyncStorage.getItem('gogood_gone_bad').then(val => {
        const prev = val ? JSON.parse(val) : [];
        const entry = {
          id: item.id, name: item.baseName, icon: item.icon, date: new Date().toISOString(),
          expiryDate: item.expiryDate, category: resolveCategory(item), storageLocation: item.category,
          daysLeft: getDaysLeft(item.expiryDate),
        };
        AsyncStorage.setItem('gogood_gone_bad', JSON.stringify([entry, ...prev]));
      });
    });
    setTimeout(() => showToast(`${item.baseName} added to your food report as gone bad`, true), 500);
    updateStats('goneBad');
  };

  // Ask why an item is being removed before doing it.
  const confirmRemove = (item: Item) => {
    showAlert(
      `Remove ${item.baseName}?`,
      "Why are you removing it? This can't be undone.",
      [
        { text: 'It went bad', style: 'destructive', onPress: () => goneBad(item) },
        { text: 'I no longer have it', onPress: () => removeItem(item.id) },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const FREE_ITEM_LIMIT = 10;

  const openAdd = () => {
    if (!isPremium && !isHouseholdJoiner && items.length >= FREE_ITEM_LIMIT) {
      showPaywall();
      return;
    }
    const defaultCat: Category = activeTab === 'all' ? 'fridge' : activeTab;
    setForm({ ...emptyForm(), category: defaultCat });
    autoFillRef.current = { expiry: '', unit: '' };
    locTouchedRef.current = activeTab !== 'all';   // adding from the Freezer tab means the freezer
    setShowCalendar(false);
    setOpenPill(null);
    setFormErrors({});
    setEditItem(null);
    loadHistory();
    setShowAdd(true);
  };

  const openEdit = (item: Item) => {
    setFormErrors({});
    locTouchedRef.current = true;
    setShowCalendar(false);
    setOpenPill(null);
    setForm({
      name: item.baseName, qty: String(item.qtyNum), unit: item.unit,
      expiryDate: item.expiryDate, category: item.category,
      protein: String(item.protein), carbs: String(item.carbs),
      fat: String(item.fat), cal: String(item.cal),
      foodCategory: item.foodCategory || '', icon: item.icon || '',
      servingSize: item.servingSize || '',
    });
    setEditItem(item);
    setShowAdd(true);
  };

  const openBarcodeScanner = async () => {
    if (!isPremium) { showPaywall(); return; }
    try {
      if (cameraPermission?.status === 'denied') {
        showAlert(
          'Camera access needed',
          'Please enable camera access in Settings to scan barcodes.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
      if (!cameraPermission?.granted) {
        const result = await requestCameraPermission();
        if (!result.granted) { showToast('Camera permission needed', true); return; }
      }
      setShowAdd(false);
      setBarcodeScanned(false);
      barcodeLockRef.current = false;
      setTimeout(() => setShowBarcodeScanner(true), 300);
    } catch {
      showToast('Could not open camera', true);
    }
  };

  const handleBarcodeScan = async ({ data }: { data: string }) => {
    if (barcodeLockRef.current) return;
    barcodeLockRef.current = true;
    setBarcodeScanned(true);
    setBarcodeProcessing(true);
    setScanSuccess(null);
    setScannedEmoji('🔍');
    const scanStart = Date.now();

    const finishScan = (success: boolean, name: string, emoji: string, formUpdater?: () => void) => {
      if (success) {
        setScannedEmoji(emoji);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      setScanSuccess(success);
      setScannedName(name);
      formUpdater?.();
      setTimeout(() => {
        setBarcodeProcessing(false);
        setShowBarcodeScanner(false);
        setTimeout(() => setShowAdd(true), 300);
      }, 1800);
    };

    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${data}.json?fields=product_name,brands,quantity,serving_size,nutriments,expiration_date,categories_tags`
      );
      const json = await res.json();

      if (json.status !== 1 || !json.product) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setBarcodeProcessing(false);
        setShowBarcodeScanner(false);
        setTimeout(() => {
          showAlert(
            'Product not found',
            'This barcode isn\'t in the Open Food Facts database.',
            [
              { text: 'Cancel', style: 'cancel', onPress: () => setBarcodeScanned(false) },
              { text: editItem ? 'Back to edit' : 'Fill in manually', onPress: () => { setShowAdd(true); } },
            ]
          );
        }, 350);
        return;
      }

      const p = json.product;
      const n = p.nutriments || {};
      const name = [p.brands, p.product_name].filter(Boolean).join(' ');

      let qty = '1'; let unit = '';
      const qtyMatch = (p.quantity || '').match(/^([\d.]+)\s*([a-zA-Z]+)/);
      if (qtyMatch) { qty = qtyMatch[1]; unit = qtyMatch[2].toLowerCase(); }

      // Never take an expiry date from the product database: it describes some
      // other package, not this one. The person sets it or scans the printed date.
      const expiryDate = '';

      const productName = p.product_name || name;
      const offCat = categoryFromOffTags(p.categories_tags || []);

      // Extract serving size in grams/ml for fallback calculation
      const servingMatch = (p.serving_size || '').match(/([\d.]+)\s*(g|ml)/i);
      const serving_g = servingMatch ? parseFloat(servingMatch[1]) : null;

      // Per-serving value: prefer _serving field, fall back to _100g × serving_g/100
      const perServing = (key: string): number | null => {
        const sv = n[`${key}_serving`];
        if (sv != null && sv > 0) return Math.round(sv);
        const per100 = n[`${key}_100g`] ?? n[key];
        if (per100 != null && per100 > 0 && serving_g) return Math.round(per100 * serving_g / 100);
        if (per100 != null && per100 > 0) return Math.round(per100);
        return null;
      };

      const cal_ps     = perServing('energy-kcal');
      const protein_ps = perServing('proteins');
      const carbs_ps   = perServing('carbohydrates');
      const fat_ps     = perServing('fat');

      const minWait = Math.max(0, 2000 - (Date.now() - scanStart));
      if (minWait > 0) await new Promise(r => setTimeout(r, minWait));
      finishScan(true, productName, getIcon(productName), () => {
        setForm(f => ({
          ...f,
          name:         name         || f.name,
          qty:          qty          || f.qty,
          unit:         unit         || f.unit,
          expiryDate:   expiryDate   || f.expiryDate,
          foodCategory: offCat       || f.foodCategory,
          cal:     cal_ps     != null ? String(cal_ps)     : f.cal,
          protein: protein_ps != null ? String(protein_ps) : f.protein,
          carbs:   carbs_ps   != null ? String(carbs_ps)   : f.carbs,
          fat:     fat_ps     != null ? String(fat_ps)     : f.fat,
        }));
      });
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setBarcodeProcessing(false);
      setShowBarcodeScanner(false);
      setTimeout(() => {
        showAlert(
          'Lookup failed',
          'Couldn\'t reach the product database. Check your connection, or add the item manually.',
          [
            { text: 'Cancel', style: 'cancel', onPress: () => setBarcodeScanned(false) },
            { text: 'Add manually', onPress: () => setShowAdd(true) },
          ]
        );
      }, 350);
    }
  };

  const doScanReceipt = async (
    source: 'camera' | 'library',
    storeName?: string,
    mode: 'receipt' | 'photo' | 'labels' = 'receipt',
    locationHint: Category | null = null,
    welcome = false,   // the new-account "Snap your food" photo
  ) => {
    const isPhoto = mode !== 'receipt'; // photo of items or of several labels
    const abort = new AbortController();
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') { showToast('Camera permission needed', true); return; }
        // 0.7 keeps receipt text sharp while staying well under the ~5 MB image limit
        result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7 });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') { showToast('Photo library access needed', true); return; }
        result = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.7, mediaTypes: ['images'], preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
      }
      if (result.canceled || !result.assets?.[0]?.base64) { return; }
      // Close the BottomSheet Modal first — iOS only allows one Modal at a time.
      // Wait for its 280ms close animation to fully unmount before showing the overlay.
      setShowAdd(false);
      // Wait for the Add sheet and photo picker to fully close: iOS silently skips
      // presenting the full-screen scanning overlay while another pop-up is closing.
      await new Promise<void>(r => setTimeout(r, 750));
      setScanMode(mode);
      scanAbortRef.current = abort;
      setScanningReceipt(true);
      // Photos of items/labels: read the text on the phone first and send it along,
      // so names and dates come from what's actually printed.
      const ocrLines = isPhoto ? await readTextOnDevice(result.assets[0].uri) : null;
      if (abort.signal.aborted) return;
      const { data: { session } } = await import('../lib/supabase').then(m => m.supabase.auth.getSession());
      if (!session) { showToast('Please sign in to scan receipts', true); setScanningReceipt(false); return; }
      const res = await fetch(`${SUPABASE_URL}/functions/v1/scan-receipt`, {
        method: 'POST',
        signal: abort.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({
          imageBase64: result.assets[0].base64,
          mimeType: imageMimeFromBase64(result.assets[0].base64!),
          storeName: storeName ?? null,
          mode,
          locationHint,
          ocrText: ocrLines?.length ? ocrLines.join('\n').slice(0, 8000) : null,
          welcome,
        }),
      });
      // Read as text first: if Supabase stops the function (time/memory/size limit) the
      // reply isn't our usual JSON, and we still want a useful message.
      const rawText = await res.text();
      let data: any = {};
      try { data = JSON.parse(rawText); } catch { /* non-JSON gateway reply */ }
      if (__DEV__) console.log('[scan-receipt] status', res.status, rawText.slice(0, 300));
      if (__DEV__ && data._debug) console.log('[scan-receipt debug]', JSON.stringify(data._debug, null, 2));
      if (!res.ok && !data.message) {
        data.message = res.status === 413
          ? 'That image is too large to upload. Try a closer photo, or crop the screenshot to just the items.'
          : (res.status === 504 || res.status === 546 || res.status === 408)
            ? (isPhoto
                ? 'That photo took too long to read. Try a photo of one shelf at a time.'
                : 'That receipt took too long to read. Try scanning it in two parts (top half, then bottom half).')
            : `The scan service had a problem (error ${res.status}). Please try again.`;
      }
      if (data.error === 'scan_limit') {
        setScanningReceipt(false);
        setTimeout(() => showScanLimit(data), 400);
        return;
      }
      if (!data.sessionId) {
        if (__DEV__) console.log('[scan-receipt] failed:', data.error, data.debug);
        // Close the blocking overlay first — an alert shown on top of it would be dismissed with it
        setScanningReceipt(false);
        setTimeout(() => showAlert(
          isPhoto ? 'No Items Found' : 'Receipt Not Recognized',
          data.message
            ?? (isPhoto
              ? 'Try a closer, well-lit photo with labels facing the camera.'
              : 'Make sure the entire receipt is visible, well-lit, and the text is in focus. Screenshots of digital receipts work too.\n\nTip: item number codes on your receipt help us look up exact nutrition info.'),
          [{ text: 'Try Again', onPress: () => (welcome ? snapYourFood() : isPhoto ? snapFromAdd() : receiptFromAdd()) }, { text: 'Cancel', style: 'cancel' }],
        ), 400);
        return;
      }
      router.push({ pathname: '/receipt-review', params: { sessionId: data.sessionId, storeName: storeName ?? '', mode } } as any);
    } catch {
      if (!abort.signal.aborted) showToast(`${isPhoto ? 'Photo' : 'Receipt'} scan failed — check your connection`, true);
    } finally {
      if (scanAbortRef.current === abort) scanAbortRef.current = null;
    }
    if (!abort.signal.aborted) setScanningReceipt(false);
  };

  // Stop waiting for the current receipt/photo scan and close the scanning card
  const cancelScan = () => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    setScanningReceipt(false);
    Haptics.selectionAsync();
    showToast('Scan cancelled');
  };

  // Out of picture scans for the month
  const showScanLimit = (data: { message?: string; pro?: boolean }) => {
    showAlert(
      'Monthly scans used up',
      data.message ?? "You've used this month's scans. They reset on the 1st. Barcode scanning still works.",
      data.pro
        ? [{ text: 'OK' }]
        : [{ text: 'See Go Good Pro', onPress: () => showPaywall() }, { text: 'Not now', style: 'cancel' }],
    );
  };

  // "Snap your food": one photo of the fridge, freezer or pantry fills it in.
  // Pro accounts can always do this (it's the "several items" label scan); free
  // accounts get it once, when they start.
  const snapYourFood = () => {
    if (!isPremium && !welcomeSnapFree) { showPaywall(); return; }
    const welcome = true; // the server only gives the free snap to free accounts
    const takeFrom = (loc: Category) => showAlert(
      `Snap your ${loc}`,
      'Open it up and fit as much as you can in one well-lit photo, with labels facing you.',
      [
        { text: 'Take photo',                onPress: () => doScanReceipt('camera',  undefined, 'labels', loc, welcome) },
        { text: 'Choose from photo library', onPress: () => doScanReceipt('library', undefined, 'labels', loc, welcome) },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
    showAlert('What are you snapping?', undefined, [
      { text: 'Fridge',  onPress: () => takeFrom('fridge') },
      { text: 'Freezer', onPress: () => takeFrom('freezer') },
      { text: 'Pantry',  onPress: () => takeFrom('pantry') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const showSnapCard = hydrated && !snapCardDismissed && items.length === 0
    && (isPremium || welcomeSnapFree === true);

  const dismissSnapCard = () => {
    setSnapCardDismissed(true);
    AsyncStorage.setItem(SNAP_CARD_DISMISSED_KEY, '1');
    Haptics.selectionAsync();
  };

  const scanReceipt = () => {
    if (!isPremium) { showPaywall(); return; }
    showAlert(
      'Scan a receipt',
      'Take a photo of your Walmart receipt or pick one from your photos. Item codes on it help us find exact nutrition.',
      [
        { text: 'Take photo',              onPress: () => doScanReceipt('camera',  'Walmart') },
        { text: 'Choose from photo library', onPress: () => doScanReceipt('library', 'Walmart') },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };


  // Add sheet tiles: each one opens the camera straight away.
  const snapFromAdd = (source: 'camera' | 'library' = 'camera') => {
    if (!isPremium && !welcomeSnapFree) { showPaywall(); return; }
    const hint: Category | null = activeTab === 'all' ? null : activeTab;
    doScanReceipt(source, undefined, 'labels', hint, !isPremium);
  };
  const receiptFromAdd = (source: 'camera' | 'library' = 'camera') => {
    if (!isPremium) { showPaywall(); return; }
    doScanReceipt(source, 'Walmart');
  };
  const useExistingPhoto = () => showAlert('Use a photo you already took', undefined, [
    { text: 'Photo of my food', onPress: () => snapFromAdd('library') },
    { text: 'Receipt',          onPress: () => receiptFromAdd('library') },
    { text: 'Cancel', style: 'cancel' },
  ]);

  // Label button: one item (fills the expiry date in this form) or several items
  // (adds them all for review), from the camera or the photo library.
  const scanLabel = () => {
    const pickSource = (onPick: (src: 'camera' | 'library') => void, title: string, message?: string) =>
      showAlert(title, message, [
        { text: 'Take photo',                onPress: () => onPick('camera') },
        { text: 'Choose from photo library', onPress: () => onPick('library') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    showAlert(
      'Scan labels',
      'One item fills in its expiry date. Several items adds everything in a photo of your fridge, a shelf or the counter.',
      [
        { text: 'One item', onPress: () => pickSource(src => scanSingleLabel(src), 'Scan one label', 'Get the expiry date in frame and in focus.') },
        {
          text: 'Several items',
          onPress: () => {
            if (!isPremium) { showPaywall(); return; }
            const hint: Category | null = activeTab === 'all' ? null : activeTab;
            pickSource(src => doScanReceipt(src, undefined, 'labels', hint), 'Scan several items', 'Fit everything in one well-lit photo with labels facing you.');
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const scanSingleLabel = async (source: 'camera' | 'library' = 'camera') => {
    setScanning(true);
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') { showToast('Camera permission needed', true); setScanning(false); return; }
        result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7 });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') { showToast('Photo library access needed', true); setScanning(false); return; }
        result = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.7, mediaTypes: ['images'], preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
      }
      if (result.canceled || !result.assets?.[0]?.base64) { setScanning(false); return; }
      // Read the label on the phone first (Apple Vision / ML Kit). If it finds the
      // date we're done — no upload, no AI call.
      const onDeviceLines = await readTextOnDevice(result.assets[0].uri);
      const onDeviceDate = onDeviceLines ? parseExpiryFromText(onDeviceLines) : null;
      if (onDeviceDate) {
        setForm(f => ({ ...f, expiryDate: onDeviceDate }));
        showToast('Expiry date captured');
        setScanning(false);
        return;
      }
      setShowAdd(false);
      await new Promise<void>(r => setTimeout(r, 320));
      setScanningLabel(true);
      const labelStart = Date.now();
      const base64 = result.assets[0].base64!;
      const { data: { session } } = await import('../lib/supabase').then(m => m.supabase.auth.getSession());
      if (!session) throw new Error('Please sign in to scan labels');
      const res = await fetch(`${SUPABASE_URL}/functions/v1/scan-receipt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({ imageBase64: base64, mimeType: imageMimeFromBase64(base64), mode: 'expiry' }),
      });
      const json = await res.json().catch(() => ({} as any));
      if (json.error === 'scan_limit') {
        setScanningLabel(false);
        setScanning(false);
        setTimeout(() => showScanLimit(json), 400);
        return;
      }
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const labelWait = Math.max(0, 2500 - (Date.now() - labelStart));
      if (labelWait > 0) await new Promise(r => setTimeout(r, labelWait));
      setScanningLabel(false);
      setTimeout(() => setShowAdd(true), 320);
      if (!json.expiryDate) { showToast('No expiry date found on label', true); setScanning(false); return; }
      setForm(f => ({ ...f, expiryDate: json.expiryDate }));
      showToast('Expiry date captured');
    } catch (e: any) {
      setScanningLabel(false);
      setTimeout(() => setShowAdd(true), 320);
      showToast(`Scan failed: ${e.message || 'unknown error'}`, true);
    }
    setScanning(false);
  };

  const saveToHistory = async (item: Item) => {
    try {
      const raw = await AsyncStorage.getItem(HISTORY_KEY);
      const prev: HistoryItem[] = raw ? JSON.parse(raw) : [];
      const entry: HistoryItem = {
        id: String(Date.now()),
        name: item.baseName || item.name,
        icon: item.icon,
        unit: item.unit,
        category: item.category,
        foodCategory: item.foodCategory || '',
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat,
        cal: item.cal,
        servingSize: item.servingSize || undefined,
        savedAt: Date.now(),
      };
      // Deduplicate by name — keep most recent occurrence only
      const deduped = prev.filter(h => h.name.toLowerCase() !== entry.name.toLowerCase());
      // Prune to last 30 days and cap at 200 entries
      const cutoff = Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000;
      const next = [entry, ...deduped].filter(h => h.savedAt >= cutoff).slice(0, 200);
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {}
  };

  const loadHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem(HISTORY_KEY);
      if (!raw) return;
      const all: HistoryItem[] = JSON.parse(raw);
      const cutoff = Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000;
      setItemHistory(all.filter(h => h.savedAt >= cutoff).slice(0, 50));
    } catch {}
  };

  const prefillFromHistory = (h: HistoryItem) => {
    Haptics.selectionAsync();
    setForm(f => ({
      ...f,
      name: h.name,
      icon: h.icon,
      unit: h.unit,
      category: h.category,
      foodCategory: h.foodCategory,
      protein: h.protein > 0 ? String(h.protein) : '',
      carbs:   h.carbs   > 0 ? String(h.carbs)   : '',
      fat:     h.fat     > 0 ? String(h.fat)     : '',
      cal:     h.cal     > 0 ? String(h.cal)     : '',
      servingSize: h.servingSize || '',
    }));
  };

  // Open the extra details when the item already has nutrition (editing, or filled by a scan)
  useEffect(() => {
    if (showAdd) setShowFormMore(!!(form.protein || form.carbs || form.fat || form.cal || form.servingSize));
  }, [showAdd, form.protein, form.cal]);

  const saveItem = () => {
    const safeName   = (form.name || '').trim();
    const safeExpiry = (form.expiryDate || '').trim();

    // Every required field gets its own message so the user can see exactly what's missing.
    const REQUIRED_MSG = 'Make sure to type something here so GoGood can accurately help reduce your food waste.';
    const errors: Record<string, string> = {};
    if (!safeName) errors.name = REQUIRED_MSG;
    const qtyStr  = (form.qty || '').trim() || '1';
    const unitStr = (form.unit || '').trim() || 'count';
    if (!(parseFloat(qtyStr) > 0)) errors.qty = 'Enter a number above 0 so GoGood knows how much you have.';
    if (!safeExpiry || !/^\d{4}-\d{2}-\d{2}$/.test(safeExpiry) || isNaN(new Date(safeExpiry).getTime())) {
      errors.expiryDate = 'Set the date from the package so GoGood can remind you before it goes bad.';
    }
    setFormErrors(errors);
    if (errors.qty) setOpenPill('amount');
    else if (errors.expiryDate) setOpenPill('date');
    if (Object.keys(errors).length > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    // Soft check: first save with an odd unit ("can" of butter) shows a note; saving again keeps it
    const unitKey = `${safeName}|${form.unit}`.toLowerCase();
    if (unitWarning(safeName, form.unit || '') && unitNudgedFor !== unitKey) {
      setUnitNudgedFor(unitKey);
      setOpenPill('amount');
      Haptics.selectionAsync();
      return;
    }
    const days  = getDaysLeft(safeExpiry);
    const badge = getBadge(days, form.category);
    const existing = items.filter(i =>
      (i.baseName || '').toLowerCase() === safeName.toLowerCase() &&
      i.category === form.category &&
      (!editItem || i.id !== editItem.id)
    );
    const batchNum = !editItem && existing.length > 0 ? existing.length + 1 : (editItem ? editItem.batch : 1);
    const built: Item = {
      id:         editItem ? editItem.id : newItemId(),
      ...(editItem?.ownerId ? { ownerId: editItem.ownerId } : {}),
      icon:       form.icon || getIcon(safeName),
      name:       safeName,
      baseName:   safeName,
      batch:      batchNum,
      qty:        (qtyStr + ' ' + unitStr).trim(),
      expiryDate: safeExpiry,
      expires:    getExpiryText(days),
      badge, days,
      protein:  parseFloat(form.protein) || 0,
      carbs:    parseFloat(form.carbs)   || 0,
      fat:      parseFloat(form.fat)     || 0,
      cal:      parseFloat(form.cal)     || 0,
      qtyNum:   parseFloat(qtyStr)        || 1,
      unit:     unitStr,
      addedAt:      editItem ? editItem.addedAt : Date.now(),
      foodCategory: form.foodCategory || getFoodCategory(safeName),
      servingSize:  form.servingSize || undefined,
      category: (() => {
        const fc = form.foodCategory || getFoodCategory(safeName);
        return fc === 'Leftovers' ? 'fridge' : form.category;
      })(),
    };

    const doSave = (item: Item) => {
      if (editItem) {
        setItems(prev => prev.map(i => i.id === editItem.id ? item : i));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast(`${safeName} updated`);
      } else {
        setItems(prev => [...prev, item]);
        setNextId(prev => prev + 1);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        triggerSuccess();
        showToast(`${safeName} added`);
        updateStats('totalAdded');
      }
      setShowAdd(false);
      saveToHistory(item);
      setLastSaved(item);
      setTimeout(() => setShowSaveConfirm(true), 350);
    };

    const warning = getStorageWarning(safeName, built.category);
    if (warning) {
      showAlert(
        'Heads up — storage mismatch',
        `${warning}\n\nGeneral guidance only. Follow the storage instructions on the package.`,
        [
          { text: 'Change location', style: 'cancel' },
          { text: 'Store here anyway', onPress: () => doSave(built) },
        ]
      );
    } else {
      doSave(built);
    }
  };

  // Smooth expand/collapse for category sections: rows fade in/out while the
  // list below glides into place.
  const animateSections = () => {
    LayoutAnimation.configureNext({
      duration: 280,
      create:  { type: 'easeInEaseOut', property: 'opacity' },
      update:  { type: 'spring', springDamping: 0.85 },
      delete:  { type: 'easeInEaseOut', property: 'opacity', duration: 180 },
    });
  };

  const toggleSection = (key: string) => {
    animateSections();
    setClosedSections(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      AsyncStorage.setItem('gogood_closed_sections', JSON.stringify([...next]));
      return next;
    });
  };

  // Renders category rows (with collapse) for a given list of items.
  // locPrefix makes category keys unique per-location in the All view.
  const renderCategorySection = (sectionItems: Item[], locPrefix = '') => {
    const grouped: Record<string, Item[]> = {};
    sectionItems.forEach(item => {
      const cat = resolveCategory(item);
      (grouped[cat] = grouped[cat] || []).push(item);
    });
    return CATEGORY_ORDER
      .filter(cat => grouped[cat]?.length > 0)
      .map(cat => {
        const key      = `${activeTab}_${locPrefix ? `${locPrefix}::${cat}` : cat}`;
        const group    = [...grouped[cat]].sort((a, b) => {
          if (sortBy === 'alpha')       return (a.baseName||'').localeCompare(b.baseName||'');
          if (sortBy === 'alphaDesc')   return (b.baseName||'').localeCompare(a.baseName||'');
          if (sortBy === 'protein')     return b.protein - a.protein;
          if (sortBy === 'proteinAsc')  return a.protein - b.protein;
          if (sortBy === 'cal')         return b.cal - a.cal;
          if (sortBy === 'calAsc')      return a.cal - b.cal;
          if (sortBy === 'qty')         return b.qtyNum - a.qtyNum;
          if (sortBy === 'qtyAsc')      return a.qtyNum - b.qtyNum;
          if (sortBy === 'recent')      return b.addedAt - a.addedAt;
          if (sortBy === 'oldest')      return a.addedAt - b.addedAt;
          return getDaysLeft(a.expiryDate) - getDaysLeft(b.expiryDate); // default: soonest first
        });
        const collapsed = closedSections.has(key);
        return (
          <View key={key}>
            <TouchableOpacity
              style={[styles.categoryHeader, locPrefix ? styles.categoryHeaderNested : undefined]}
              onPress={() => toggleSection(key)}
              activeOpacity={0.7}
            >
              <View style={[styles.categoryHeaderLine, { backgroundColor: colors.border }]} />
              <View style={styles.categoryHeaderCenter}>
                <MaterialCommunityIcons name={CATEGORY_GLYPHS[cat] ?? 'silverware-fork-knife'} size={14} color={colors.textMuted} />
                <Text style={[styles.categoryHeaderText, { color: colors.textSub }]}>{cat}</Text>
                <View style={[styles.categoryCountPill, { backgroundColor: colors.border }]}>
                  <Text style={[styles.categoryHeaderCount, { color: colors.textSub }]}>{group.length}</Text>
                </View>
                <Ionicons
                  name="chevron-down"
                  size={12}
                  color={colors.textMuted}
                  style={collapsed ? styles.categoryChevronCollapsed : undefined}
                />
              </View>
              <View style={[styles.categoryHeaderLine, { backgroundColor: colors.border }]} />
            </TouchableOpacity>
            {!collapsed && group.map(item => renderItemCard(item))}
          </View>
        );
      });
  };

  const renderItems = () => {
    // ── By date (the default) ──────────────────────────────────────
    if (sortBy === 'date') {
      return (
        <>
          {dateGroups.map(g => (
            <View key={g.name}>
              <View style={styles.dateHeader}>
                <Text style={styles.dateHeaderText} accessibilityRole="header">{g.name}</Text>
                <Text style={styles.dateHeaderCount}>{g.items.length}</Text>
              </View>
              {g.items.map(item => renderItemCard(item))}
            </View>
          ))}
        </>
      );
    }

    // ── Flat / sorted mode ─────────────────────────────────────────
    if (sortBy === 'expiry' || sortBy === 'expiryAsc' || hasFilters) {
      return <>{filtered.map(item => renderItemCard(item))}</>;
    }

    // ── Category tree (all tabs) ────────────────────────────────────
    return <>{renderCategorySection(filtered)}</>;
  };

  // ── Sort & Filter building blocks ────────────────────────────────────────────
  // Collapsible section: header shows the title, the current selection, and a chevron.
  const sfSection = (key: string, title: string, summary: string, body: React.ReactNode) => {
    const open = openSf.has(key);
    return (
      <View key={key} style={[styles.sfSection, { borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.sfSectionHeader}
          activeOpacity={0.7}
          onPress={() => {
            animateSections();
            setOpenSf(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
          }}
        >
          <Text style={[styles.sfSectionTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.sfSectionSummary, { color: colors.accentText }]} numberOfLines={1}>{summary}</Text>
          <Text style={{ fontSize: 14, color: colors.textMuted, marginLeft: 6 }}>{open ? '⌄' : '›'}</Text>
        </TouchableOpacity>
        {open && <View style={{ paddingBottom: 12 }}>{body}</View>}
      </View>
    );
  };

  // One row of equal-width option buttons, with an optional label on the left.
  // `columns` pads short rows so buttons stay the same width as rows above them.
  const sfOptionRow = (
    label: string | null,
    options: { key: string; label: string; sub?: string; selected: boolean; onPress: () => void; selectedBg?: string; selectedText?: string }[],
    columns = options.length,
    rowKey?: string,
  ) => (
    <View key={rowKey ?? label ?? options.map(o => o.key).join('-')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {label && <Text style={[styles.sfRowLabel, { color: colors.textSub }]}>{label}</Text>}
      {options.map(o => (
        <TouchableOpacity
          key={o.key}
          style={[
            styles.sfChip,
            { borderColor: colors.border, backgroundColor: colors.surface },
            o.selected && { backgroundColor: o.selectedBg ?? colors.btnPrimary, borderColor: o.selectedBg ?? colors.btnPrimary },
          ]}
          onPress={o.onPress}
          activeOpacity={0.75}
        >
          <Text
            style={[styles.sfChipText, { color: colors.textSub }, o.selected && { color: o.selectedText ?? 'white' }]}
            numberOfLines={1}
          >
            {o.label}
          </Text>
          {o.sub ? (
            <Text style={{ fontSize: 10, marginTop: 1, color: o.selected ? (o.selectedText ?? 'white') : colors.textMuted }}>{o.sub}</Text>
          ) : null}
        </TouchableOpacity>
      ))}
      {Array.from({ length: Math.max(0, columns - options.length) }, (_, i) => <View key={`pad-${i}`} style={{ flex: 1 }} />)}
    </View>
  );

  // Food due in the next three days, on top of the by-date list.
  const renderUseFirst = () => useFirst.length === 0 ? null : (
    <View style={styles.useFirst}>
      <View style={styles.useFirstHead}>
        <Text style={styles.useFirstTitle} accessibilityRole="header">Use first</Text>
        <Text style={styles.useFirstCount}>{useFirst.length} in the next 3 days</Text>
      </View>
      {useFirst.map(item => renderItemCard(item))}
      <TouchableOpacity
        style={[styles.useFirstBtn, raisedGreen(isDark)]}
        onPress={() => router.navigate('/(tabs)/goodbot' as any)}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Text style={styles.useFirstBtnText}>Ask Good Bot what to make</Text>
      </TouchableOpacity>
    </View>
  );

  // Item count and the Sort & Filter button, under the Use first card.
  const renderListBar = () => (
    <View style={styles.sortBar}>
      <Text style={styles.sortBarLabel}>
        {filtered.length} item{filtered.length === 1 ? '' : 's'} · {sortBy === 'date' ? 'swipe left when used' : SORT_LABELS[sortBy].toLowerCase()}
      </Text>
      <TouchableOpacity style={styles.sortFilterBtn} onPress={() => setShowSortFilter(true)} accessibilityRole="button">
        {hasFilters && (
          <View style={styles.filterBadge}>
            <Text style={styles.filterBadgeText}>
              {filterExpiry.length + filterFoodCats.length + filterNutrition.length}
            </Text>
          </View>
        )}
        <Text style={styles.sortFilterBtnText}>sort & filter</Text>
      </TouchableOpacity>
    </View>
  );

  const renderItemCard = (item: Item) => {
    const liveDays    = getDaysLeft(item.expiryDate);
    const liveBadge   = getBadge(liveDays, item.category);
    const liveExpires = getExpiryText(liveDays);
    const { x, op }   = getRemoveAnim(item.id);
    const { brand, product } = splitBrand(item.baseName);
    const qtyText     = item.unit ? `${fmtQty(item.qtyNum)} ${item.unit}` : item.qty || fmtQty(item.qtyNum);
    const place       = item.category.charAt(0).toUpperCase() + item.category.slice(1);
    return (
    <Animated.View key={item.id} style={{ transform: [{ translateX: x }], opacity: op, marginBottom: styles.itemWrapMargin.height }}>
    <SwipeRow
      label="Used it"
      accessibilityLabel={`Used ${item.baseName}`}
      open={swipedId === item.id}
      onOpenChange={open => { lastSwipe.current = Date.now(); setSwipedId(prev => open ? item.id : prev === item.id ? null : prev); }}
      onSwipeStart={() => { lastSwipe.current = Date.now(); setSwipedId(item.id); setExpanded(null); }}
      onAction={() => goneGood(item, -1)}
    >
    <View style={[styles.itemCard, expanded === item.id && styles.itemCardExpanded]}>
      <TouchableOpacity
        style={styles.itemMain}
        accessibilityActions={[{ name: 'used', label: 'Used it' }]}
        onAccessibilityAction={() => goneGood(item)}
        onPress={() => {
          if (Date.now() - lastSwipe.current < 150) return;      // the end of a swipe, not a tap
          if (swipedId === item.id) { setSwipedId(null); return; } // tapping a swiped card closes it
          setSwipedId(null);
          Haptics.selectionAsync();
          LayoutAnimation.configureNext({
            duration: 180,
            create:  { type: 'easeInEaseOut', property: 'opacity' },
            update:  { type: 'spring', springDamping: 0.8 },
            delete:  { type: 'easeInEaseOut', property: 'opacity' },
          });
          setExpanded(prev => prev === item.id ? null : item.id);
        }}
        activeOpacity={0.7}
      >
        <FoodIcon emoji={item.icon} size={36} />
        <View style={styles.itemInfo}>
          {brand ? <Text style={styles.itemBrand} numberOfLines={1}>{brand}</Text> : null}
          <Text style={[styles.itemName, liveBadge === 'black' && { color: colors.textSub }]} numberOfLines={expanded === item.id ? undefined : 2}>
            {product}
            {item.batch > 1 && <Text style={styles.batchInline}> · batch {item.batch}</Text>}
          </Text>
          <Text style={styles.itemQty}>{activeTab === 'all' ? `${qtyText} · ${place}` : qtyText}</Text>
        </View>
        <View style={styles.itemRight}>
          <View style={[styles.badge, { backgroundColor: iconBg[liveBadge] }]}>
            <Text style={[styles.badgeText, { color: badgeSoft[liveBadge].text }]}>{liveExpires}</Text>
          </View>
        </View>
      </TouchableOpacity>

      {expanded === item.id && (
        <View style={styles.itemDetail}>
          {item.servingSize ? (
            <Text style={{ fontSize: 10, color: colors.textMuted }}>serving: {item.servingSize}</Text>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              { label: 'Used it',       onPress: () => goneGood(item), primary: true },
              { label: 'Use a portion', onPress: () => { setUseModalItem(item); setUseAmount(''); } },
              { label: 'Edit',          onPress: () => openEdit(item) },
              { label: 'Remove',        onPress: () => confirmRemove(item) },
            ].map(b => (
              <TouchableOpacity
                key={b.label}
                style={[styles.itemAction, { borderColor: colors.border, backgroundColor: colors.surface }, b.primary && { borderColor: colors.btnPrimary, backgroundColor: colors.btnPrimary }]}
                onPress={b.onPress}
                accessibilityRole="button"
                activeOpacity={0.75}
              >
                <Text style={[styles.sfChipText, { color: b.primary ? colors.btnPrimaryText : colors.textSub }]} numberOfLines={1}>{b.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
    </SwipeRow>
    </Animated.View>
    );
  };

  return (
    <View style={styles.safeArea}>
      <ScanStatusStrip
        visible={scanningReceipt}
        blocking
        label={scanMode === 'receipt' ? 'Scanning receipt' : 'Finding your items'}
        sublabel={scanMode !== 'receipt'
          ? 'Please stay on this screen. This can take up to a minute.'
          : 'Please stay on this screen. Long receipts can take up to a minute.'}
        slowHint="Still working — identifying every item and looking up nutrition."
        onCancel={cancelScan}
      />
      <ScanStatusStrip visible={scanningLabel}   label="reading label"    sublabel="Extracting expiry date…" />
      <BarcodeScanStrip visible={barcodeProcessing} scanSuccess={scanSuccess} scannedEmoji={scannedEmoji} scannedName={scannedName} />
      <StatusBar style={colors.statusBar} backgroundColor={colors.bg} />
      <Animated.View style={[styles.container, { opacity: screenFade, transform: [{ translateY: screenSlide }] }]}>

        {blastVisible && <ConfettiBlast good={true}  onDone={() => setBlastVisible(false)} />}
        {badVisible   && <ConfettiBlast good={false} onDone={() => setBadVisible(false)}  />}
        {showSuccess && (
          <Animated.View
            style={[styles.successOverlay, { opacity: successAnim, transform: [{ scale: successAnim }] }]}
            pointerEvents="none"
          >
            <View style={styles.successCircle}>
              <Text style={{ fontSize: 34, color: 'white' }}>✓</Text>
            </View>
          </Animated.View>
        )}

        <Animated.View style={[
          styles.toast,
          toastBad && styles.toastBad,
          undoShowing && { bottom: tabSpace + 76 }, // clear of the Undo bar
          { opacity: toastAnim, transform: [{ translateY: toastAnim.interpolate({ inputRange: [0,1], outputRange: [-16, 0] }) }] }
        ]}>
          <Text style={styles.toastText}>{toastMsg}</Text>
        </Animated.View>

        {/* ── Header ── */}
        <Animated.View style={{ transform: [{ scale: heroScale }] }}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {menuBtn}
          <Text style={styles.logo}>go<Text style={styles.logoGreen}>good</Text></Text>
          <HeaderAddButton onPress={openAdd} accessibilityLabel="Add item" />
        </View>
        </Animated.View>

        {/* ── Search row ── */}
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={17} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder={activeTab === 'all' ? 'search all your food...' : `search your ${activeTab}...`}
              placeholderTextColor={colors.placeholder}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={{ color: colors.textMuted, fontSize: 14, paddingHorizontal: 4 }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ── Tabs ── */}
        <View style={styles.tabs}>
          {(['all', 'fridge', 'freezer', 'pantry'] as const).map(tab => (
            <TouchableOpacity key={tab} style={[styles.tab, activeTab === tab && styles.tabActive]} onPress={() => switchTab(tab)} activeOpacity={0.8}>
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>


        <Animated.View style={{ flex: 1, opacity: contentOpacity, transform: [{ translateY: contentSlide }] }}>
        {/* ── Items ── */}
        <View style={{ flex: 1 }}>
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: INVENTORY_FADE_H - 16, paddingBottom: tabSpace + 12 }}>
          <Animated.View style={{ opacity: listFade, transform: [{ translateY: listSlide }] }}>
            {/* "Snap your food": new accounts with an empty kitchen */}
            {showSnapCard && (
              <View style={[styles.snapCard, raised(isDark, 'md')]}>
                <View style={styles.snapIcon}>
                  <Ionicons name="camera" size={24} color="#fff" />
                </View>
                <Text style={styles.snapTitle}>Snap a photo of your fridge</Text>
                <Text style={styles.snapSub}>
                  Take one photo of your fridge, freezer or pantry and GoodBot fills in your kitchen for you.
                </Text>
                {!isPremium && <Text style={styles.snapFree}>Your first snap is free</Text>}
                <TouchableOpacity style={[styles.snapBtn, raisedGreen(isDark)]} onPress={snapYourFood} activeOpacity={0.85}>
                  <Ionicons name="camera-outline" size={18} color="#fff" />
                  <Text style={styles.snapBtnText}>Snap a photo</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={dismissSnapCard} hitSlop={10} style={{ marginTop: 12 }}>
                  <Text style={styles.snapLater}>Not now</Text>
                </TouchableOpacity>
              </View>
            )}
            {renderUseFirst()}
            {hydrated && (items.length > 0 || hasFilters) && renderListBar()}
            {/* Don't show "empty" until items have finished loading */}
            {(filtered.length === 0 && !hydrated) || showSnapCard ? null : filtered.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>{searchQuery || filterFoodCats.length > 0 || filterExpiry.length > 0 || filterNutrition.length > 0 ? 'No matches' : activeTab === 'all' ? 'Your kitchen is empty' : `Your ${activeTab} is empty`}</Text>
                <Text style={styles.emptySub}>{searchQuery || filterFoodCats.length > 0 || filterExpiry.length > 0 || filterNutrition.length > 0 ? 'Try a different search, or clear your filters.' : activeTab === 'all' ? 'Tap + to add something, or scan a receipt to add a whole trip at once.' : `Nothing in your ${activeTab} yet. Tap + to add something.`}</Text>
              </View>
            ) : renderItems()}
          </Animated.View>
        </ScrollView>
        {/* Items fade out as they scroll up under the sort bar */}
        <TopFade color={colors.bg} height={INVENTORY_FADE_H} />
        </View>

        </Animated.View>

        {undo && (
          <View style={[styles.undoBar, { bottom: tabSpace + 14 }]} accessibilityLiveRegion="polite">
            <Text style={styles.undoText} numberOfLines={2}>{undo.item.baseName} marked gone good</Text>
            <TouchableOpacity style={styles.undoBtn} onPress={undoGoneGood} accessibilityRole="button" accessibilityLabel={`Undo, put ${undo.item.baseName} back`}>
              <Text style={styles.undoBtnText}>Undo</Text>
            </TouchableOpacity>
          </View>
        )}

        {drawerEl}

        {/* ── Use a Portion ── */}
        <BottomSheet visible={!!useModalItem} onClose={() => { setUseModalItem(null); setUseAmount(''); }}>
          <Text style={styles.modalTitle}>Use a portion</Text>
          <Text style={{ color: colors.textSub, fontSize: 13, marginBottom: 16 }}>
            You have: {fmtQty(useModalItem?.qtyNum ?? 0)}{useModalItem?.unit ? ` ${useModalItem.unit}` : ''}
          </Text>
          <Text style={styles.fieldLabel}>How much did you use?</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput
              style={[styles.input, { flex: 1, color: colors.inputText, backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
              value={useAmount}
              onChangeText={setUseAmount}
              keyboardType="decimal-pad"
              placeholder={useModalItem?.unit ? `e.g. 8` : 'e.g. 1'}
              placeholderTextColor={colors.placeholder}
              autoFocus
            />
            {useModalItem?.unit ? (
              <Text style={{ fontSize: 15, color: colors.text, fontWeight: '500', minWidth: 36 }}>
                {useModalItem.unit}
              </Text>
            ) : null}
          </View>
          {useAmount !== '' && !isNaN(parseFloat(useAmount)) && (
            <Text style={{ fontSize: 13, color: colors.textSub, marginTop: 8 }}>
              {parseFloat(useAmount) >= (useModalItem?.qtyNum ?? 0)
                ? 'This will mark it as gone good.'
                : `→ ${fmtQty((useModalItem?.qtyNum ?? 0) - parseFloat(useAmount))}${useModalItem?.unit ? ` ${useModalItem.unit}` : ''} remaining`}
            </Text>
          )}
          <TouchableOpacity style={[styles.addConfirmBtn, { marginTop: 16 }]} onPress={handleUseAmount}>
            <Text style={styles.addConfirmText}>
              {!isNaN(parseFloat(useAmount)) && parseFloat(useAmount) >= (useModalItem?.qtyNum ?? 0)
                ? 'Mark gone good'
                : 'Use it'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => { setUseModalItem(null); setUseAmount(''); }}>
            <Text style={styles.cancelText}>cancel</Text>
          </TouchableOpacity>
        </BottomSheet>

        {/* ── Add / Edit ── */}
        <BottomSheet visible={showAdd} onClose={() => setShowAdd(false)}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 8 }}>
            <Text style={styles.sheetTitle}>{editItem ? 'Edit item' : 'Add food'}</Text>

            {/* Scan instead of typing: one slim row */}
            {!editItem && (
              <View style={styles.scanSlimRow}>
                {([
                  { key: 'snap',    icon: 'camera-outline',  label: 'Snap a photo', run: snapFromAdd,    badge: isPremium ? null : welcomeSnapFree ? '1 free' : 'PRO' },
                  { key: 'receipt', icon: 'receipt-outline', label: 'Receipt',      run: receiptFromAdd, badge: isPremium ? null : 'PRO' },
                ] as const).map(t => (
                  <TouchableOpacity
                    key={t.key}
                    style={styles.scanSlim}
                    onPress={() => {
                      Haptics.selectionAsync();
                      Keyboard.dismiss();   // the name field opens with the keyboard up; get it out of the way
                      // Locked for this account: go straight to the upgrade screen
                      if (!isPremium && (t.key === 'receipt' || !welcomeSnapFree)) { showPaywall(); return; }
                      showAlert(t.label, undefined, [
                        { text: 'Take a photo',      onPress: () => t.run('camera') },
                        { text: 'Choose from photos', onPress: () => t.run('library') },
                        { text: 'Cancel', style: 'cancel' },
                      ]);
                    }}
                    disabled={scanningReceipt}
                    activeOpacity={0.8}
                  >
                    <Ionicons name={t.icon} size={17} color={colors.brand} />
                    <Text style={styles.scanSlimText} numberOfLines={1}>{t.label}</Text>
                    {t.badge ? <Text style={styles.scanSlimBadge}>{t.badge}</Text> : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Name */}
            <TextInput
              style={[styles.formInput, styles.nameInput, formErrors.name && styles.inputError]}
              placeholder="What is it? e.g. chicken breast"
              placeholderTextColor={colors.placeholder}
              keyboardAppearance={isDark ? 'dark' : 'light'}
              value={form.name}
              onChangeText={v => setField('name', v)}
              autoFocus={!editItem}
              autoCapitalize="sentences"
              returnKeyType="done"
            />
            {formErrors.name ? <Text style={styles.fieldError}>{formErrors.name}</Text> : null}

            {/* Go Good's guesses as three pills; tap one to change it */}
            {!!form.name.trim() && (
              <>
                <View style={styles.pillRow}>
                  {([
                    { key: 'amount', label: 'Amount',     value: `${(form.qty || '').trim() || '1'} ${(form.unit || '').trim() || 'count'}`, error: !!(formErrors.qty || formErrors.unit) },
                    { key: 'where',  label: 'Kept in',    value: form.category.charAt(0).toUpperCase() + form.category.slice(1),            error: false },
                    { key: 'date',   label: 'Good until', value: form.expiryDate ? (friendlyDate(form.expiryDate) || form.expiryDate) : 'Set date', error: !!formErrors.expiryDate },
                  ] as const).map(pl => {
                    const open = openPill === pl.key;
                    return (
                      <TouchableOpacity
                        key={pl.key}
                        style={[
                          styles.pill, { backgroundColor: colors.surface }, raised(isDark),
                          open && { borderColor: colors.btnPrimary, borderWidth: 1.5 },
                          pl.error && { borderColor: '#E0574A', borderWidth: 1.5 },
                        ]}
                        onPress={() => {
                          Haptics.selectionAsync();
                          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                          setShowCalendar(false);
                          setOpenPill(open ? null : pl.key);
                        }}
                        activeOpacity={0.8}
                        accessibilityLabel={`${pl.label}: ${pl.value}. Tap to change.`}
                      >
                        <Text style={styles.pillLabel}>{pl.label}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          {pl.key === 'date' && expirySuggested ? <Ionicons name="sparkles" size={11} color={colors.brand} /> : null}
                          <Text style={[styles.pillValue, pl.key === 'date' && !form.expiryDate && { color: colors.brand }]} numberOfLines={1}>{pl.value}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {openPill === 'amount' && (
                  <View style={[styles.pillPanel, { backgroundColor: colors.surfaceAlt }]}>
                <View style={styles.stepRow}>
                  <TouchableOpacity style={[styles.stepBtn, { backgroundColor: colors.surface }]} onPress={() => setField('qty', String(Math.max(0, Math.round(((parseFloat(form.qty) || 0) - 1) * 100) / 100) || ''))} activeOpacity={0.8}>
                    <Text style={styles.stepText}>−</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.formInput, styles.stepInput, formErrors.qty && styles.inputError]}
                    placeholder="1"
                    placeholderTextColor={colors.placeholder}
                    keyboardAppearance={isDark ? 'dark' : 'light'}
                    value={form.qty}
                    onChangeText={v => setField('qty', v.replace(/[^0-9.\/]/g, ''))}
                    keyboardType="decimal-pad"
                  />
                  <TouchableOpacity style={[styles.stepBtn, { backgroundColor: colors.surface }]} onPress={() => setField('qty', String(Math.round(((parseFloat(form.qty) || 0) + 1) * 100) / 100))} activeOpacity={0.8}>
                    <Text style={styles.stepText}>+</Text>
                  </TouchableOpacity>
                </View>
                {formErrors.qty ? <Text style={styles.fieldError}>{formErrors.qty}</Text> : null}

                {/* Unit: pick one */}
                <ScrollView style={{ marginTop: 8 }} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
                  {(form.unit && !UNIT_CHOICES.includes(form.unit) ? [form.unit, ...UNIT_CHOICES] : UNIT_CHOICES).map(u => {
                    const on = form.unit === u;
                    const nudged = !formErrors.unit && unitNudgedFor === `${(form.name || '').trim()}|${form.unit}`.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={u}
                        style={[styles.formChip, { backgroundColor: on ? colors.btnPrimary : colors.surface }, formErrors.unit && { borderColor: '#E0574A' }, on && nudged && { borderColor: '#D69A2D', borderBottomColor: '#D69A2D' }]}
                        onPress={() => setField('unit', on ? '' : u)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.formChipText, on && { color: 'white' }]}>{u}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                {formErrors.unit ? <Text style={styles.fieldError}>{formErrors.unit}</Text> : null}
                {/* Soft check: a unit that doesn't usually fit this item ("1 can of butter") */}
                {(() => {
                  const shown = unitNudgedFor === `${(form.name || '').trim()}|${form.unit}`.toLowerCase();
                  const warn = shown ? unitWarning((form.name || '').trim(), form.unit || '') : null;
                  if (!warn) return null;
                  return (
                    <View style={{ marginTop: 6 }}>
                      <Text style={styles.fieldNudge}>{warn.message}</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        {warn.suggestions.map(u => (
                          <TouchableOpacity key={u} style={[styles.formChip, { backgroundColor: colors.surface }]} onPress={() => setField('unit', u)} activeOpacity={0.8}>
                            <Text style={styles.formChipText}>Use {u}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  );
                })()}

                  </View>
                )}

                {openPill === 'where' && (
                  <View style={[styles.pillPanel, { backgroundColor: colors.surfaceAlt }]}>
                <View style={styles.segment}>
                  {(['fridge', 'freezer', 'pantry'] as const).map(cat => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.segmentBtn, form.category === cat && [{ backgroundColor: colors.surface }, raised(isDark)]]}
                      onPress={() => { locTouchedRef.current = true; Haptics.selectionAsync(); setForm(f => ({ ...f, category: cat })); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setOpenPill(null); }}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.segmentText, { color: form.category === cat ? colors.text : colors.textSub }]}>
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                  </View>
                )}

                {openPill === 'date' && (
                  <View style={[styles.pillPanel, { backgroundColor: colors.surfaceAlt }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.expiryRel, { flex: 1 }]}>
                        {form.expiryDate ? relativeDays(form.expiryDate) : 'Check the package for its date'}
                      </Text>
                      <TouchableOpacity
                        style={[styles.expiryIconBtn, showCalendar && { backgroundColor: colors.chipBg }]}
                        onPress={() => { Haptics.selectionAsync(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setShowCalendar(v => !v); }}
                        accessibilityLabel="Pick a date on a calendar"
                      >
                        <Ionicons name="calendar-outline" size={20} color={colors.brand} />
                      </TouchableOpacity>
                      <Animated.View style={{ opacity: scanning ? scanPulse : 1 }}>
                        <TouchableOpacity style={styles.expiryIconBtn} onPress={() => scanSingleLabel('camera')} disabled={scanning} accessibilityLabel="Read the date from the package">
                          <Ionicons name="scan-outline" size={20} color={colors.brand} />
                        </TouchableOpacity>
                      </Animated.View>
                    </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {quickExpiryChoices(form.category).map(c => {
                    const iso = dateInDays(c.days);
                    const on = form.expiryDate === iso && !expirySuggested;
                    return (
                      <TouchableOpacity
                        key={c.label}
                        style={[styles.formChip, { flex: 1, paddingHorizontal: 4, alignItems: 'center', backgroundColor: on ? colors.btnPrimary : colors.surface }]}
                        onPress={() => { Haptics.selectionAsync(); setField('expiryDate', iso); setShowCalendar(false); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setOpenPill(null); }}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.formChipText, on && { color: 'white' }]} numberOfLines={1}>{c.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {showCalendar && (
                  <MiniCalendar
                    value={form.expiryDate}
                    onChange={iso => { setField('expiryDate', iso); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setShowCalendar(false); setOpenPill(null); }}
                    colors={colors}
                  />
                )}
                  </View>
                )}

                {formErrors.qty ? <Text style={styles.fieldError}>{formErrors.qty}</Text> : null}
                {formErrors.expiryDate ? <Text style={styles.fieldError}>{formErrors.expiryDate}</Text> : null}
                <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 8, lineHeight: 15 }}>Use the date on the package, and trust your senses.</Text>
              </>
            )}

            {/* Optional extras, tucked away */}
            <TouchableOpacity
              style={styles.moreToggle}
              onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setShowFormMore(v => !v); }}
              activeOpacity={0.7}
            >
              <Text style={styles.moreToggleText}>{showFormMore ? 'Hide details' : 'Category, nutrition and barcode'}</Text>
              <Text style={[styles.moreToggleText, { transform: [{ rotate: showFormMore ? '90deg' : '0deg' }] }]}>›</Text>
            </TouchableOpacity>
            {showFormMore && (
              <>
                <Text style={styles.formLabel}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
                  {['', ...CATEGORY_ORDER].map(cat => {
                    const on = (form.foodCategory || '') === cat;
                    return (
                      <TouchableOpacity
                        key={cat || 'auto'}
                        style={[styles.formChip, { backgroundColor: on ? colors.btnPrimary : colors.surface }]}
                        onPress={() => { Haptics.selectionAsync(); setForm(f => ({ ...f, foodCategory: cat as any })); }}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.formChipText, on && { color: 'white' }]}>{cat || 'Auto'}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Barcode: fills in nutrition (and the name) from the package */}
                <TouchableOpacity
                  style={[styles.barcodeRow, { backgroundColor: colors.surface }, raised(isDark)]}
                  onPress={() => { Haptics.selectionAsync(); openBarcodeScanner(); }}
                  activeOpacity={0.85}
                  accessibilityLabel="Scan the barcode to fill in nutrition"
                >
                  <View style={styles.addTileIcon}>
                    <MaterialCommunityIcons name="barcode-scan" size={22} color={colors.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.addTileTitle}>Scan the barcode</Text>
                    <Text style={[styles.addTileSub, { textAlign: 'left' }]}>Fills in serving size and nutrition from the package</Text>
                  </View>
                  {!isPremium ? (
                    <View style={[styles.addTileBadge, { position: 'relative', top: 0, right: 0 }]}><Text style={styles.addTileBadgeText}>PRO</Text></View>
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  )}
                </TouchableOpacity>

                <Text style={[styles.formLabel, { marginTop: 14 }]}>Serving size</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. 1/4 cup, 1 tbsp, 100g"
                  placeholderTextColor={colors.placeholder}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  value={form.servingSize}
                  onChangeText={v => setForm(f => ({ ...f, servingSize: v }))}
                />

                <Text style={[styles.formLabel, { marginTop: 14 }]}>Nutrition per serving</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[{ key: 'protein', label: 'Protein g' }, { key: 'carbs', label: 'Carbs g' }, { key: 'fat', label: 'Fat g' }, { key: 'cal', label: 'Calories' }].map(m => (
                    <View key={m.key} style={{ flex: 1 }}>
                      <TextInput
                        style={[styles.formInput, { paddingHorizontal: 8, textAlign: 'center' }]}
                        placeholder="0"
                        placeholderTextColor={colors.placeholder}
                        keyboardAppearance={isDark ? 'dark' : 'light'}
                        value={(form as any)[m.key]}
                        onChangeText={v => setForm(f => ({ ...f, [m.key]: v }))}
                        keyboardType="numeric"
                      />
                      <Text style={styles.macroLabel}>{m.label}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            <TouchableOpacity style={[styles.addConfirmBtn, { marginTop: 18 }]} onPress={saveItem} activeOpacity={0.85}>
              <Text style={styles.addConfirmText}>
                {unitNudgedFor === `${(form.name || '').trim()}|${form.unit}`.toLowerCase() && unitWarning((form.name || '').trim(), form.unit || '')
                  ? (editItem ? 'Save anyway' : 'Add anyway')
                  : editItem ? 'Save changes' : form.name.trim() ? `Add ${form.name.trim().length > 24 ? form.name.trim().slice(0, 22) + '…' : form.name.trim()}` : 'Add'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </BottomSheet>

        {/* ── Sort & Filter ── */}
        <BottomSheet visible={showSortFilter} onClose={() => setShowSortFilter(false)}>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={[styles.modalTitle, { textAlign: 'center', marginBottom: 14 }]}>Sort & Filter</Text>

            {/* Category groups: one row of two actions */}
            <View style={styles.sfGroupRow}>
              <Text style={[styles.sfRowLabel, { color: colors.textSub }]}>Categories</Text>
              {[
                { label: 'Collapse all', onPress: collapseAll },
                { label: 'Expand all',   onPress: expandAll   },
              ].map(btn => (
                <TouchableOpacity
                  key={btn.label}
                  style={[styles.sfChip, { borderColor: colors.border, backgroundColor: colors.surface, opacity: noSections ? 0.4 : 1 }]}
                  disabled={noSections}
                  onPress={() => { animateSections(); btn.onPress(); setShowSortFilter(false); }}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.sfChipText, { color: colors.accentText }]}>{btn.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {noSections && (
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: -4, marginBottom: 8 }}>
                Sort by category with no filters to use these.
              </Text>
            )}

            {/* Sort — rows of two */}
            {sfSection('sort', 'Sort by', SORT_LABELS[sortBy], (
              <View style={{ gap: 8 }}>
                {sfOptionRow(null, [['date', 'By date'], ['category', 'By category']].map(([k, l]) => ({
                  key: k, label: l, selected: sortBy === k,
                  onPress: () => { Haptics.selectionAsync(); setSortBy(k as SortBy); },
                })))}
                {SORT_ROWS.map(row => sfOptionRow(row.title, row.options.map(([k, l]) => ({
                  key: k, label: l, selected: sortBy === k,
                  onPress: () => { Haptics.selectionAsync(); setSortBy(k); },
                }))))}
              </View>
            ))}

            {/* Filter by expiry — one row of three */}
            {sfSection('expiry', 'Expiring', filterExpiry.filter(k => k !== 'expired').length ? `${filterExpiry.filter(k => k !== 'expired').length} selected` : 'Any', (
              sfOptionRow(null, [
                { key: 'today', label: 'Today',     bg: iconBg.red,   text: badgeSoft.red.text   },
                { key: 'soon',  label: '1–3 days',  bg: iconBg.amber, text: badgeSoft.amber.text },
                { key: 'fresh', label: 'Fresh 4+',  bg: iconBg.green, text: badgeSoft.green.text },
              ].map(e => ({
                key: e.key, label: e.label, selected: filterExpiry.includes(e.key),
                selectedBg: e.bg, selectedText: e.text,
                onPress: () => setFilterExpiry(prev => prev.includes(e.key) ? prev.filter(x => x !== e.key) : [...prev, e.key]),
              })))
            ))}

            {/* Filter by food category — grid, three per row */}
            {availableFoodCats.length > 0 && sfSection('foodcat', 'Food category', filterFoodCats.length ? `${filterFoodCats.length} selected` : 'All', (
              <View style={{ gap: 8 }}>
                {chunk(availableFoodCats, 3).map((rowCats, ri) => sfOptionRow(null, rowCats.map(cat => ({
                  key: cat, label: cat, selected: filterFoodCats.includes(cat),
                  onPress: () => setFilterFoodCats(prev => prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]),
                })), 3, `fc-${ri}`))}
              </View>
            ))}

            {/* Filter by nutrition — 2 × 2 grid */}
            {sfSection('nutrition', 'Nutrition', filterNutrition.length ? `${filterNutrition.length} selected` : 'Any', (
              <View style={{ gap: 8 }}>
                {chunk([...NUTRITION_FILTERS], 2).map((rowF, ri) => sfOptionRow(null, rowF.map(f => ({
                  key: f.key, label: f.label, sub: f.desc, selected: filterNutrition.includes(f.key),
                  onPress: () => setFilterNutrition(prev => prev.includes(f.key) ? prev.filter(x => x !== f.key) : [...prev, f.key]),
                })), 2, `nf-${ri}`))}
              </View>
            ))}

            {/* Reset + Apply side by side */}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <TouchableOpacity
                style={[styles.sfFooterBtn, { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }]}
                onPress={() => { Haptics.selectionAsync(); setFilterExpiry([]); setFilterFoodCats([]); setFilterNutrition([]); setSortBy('date'); }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textSub }}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sfFooterBtn, { flex: 2, backgroundColor: colors.btnPrimary }]}
                onPress={() => setShowSortFilter(false)}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: 'white' }}>Apply</Text>
              </TouchableOpacity>
            </View>
            <View style={{ height: 20 }} />
          </ScrollView>
        </BottomSheet>

        {/* ── Barcode Scanner (absolute overlay — avoids iOS "one modal at a time" limit) ── */}
        {showBarcodeScanner && (
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000', zIndex: 999 }]}>
            {/* Layer 1 — full-screen live camera feed */}
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              onBarcodeScanned={handleBarcodeScan}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'] }}
            />

            {/* Layer 2 — solid mask with a transparent cutout for the scan window */}
            <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.76)' }} />
              <View style={{ flexDirection: 'row', height: 160 }}>
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.76)' }} />
                <View style={{ width: 280 }} />
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.76)' }} />
              </View>
              <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.76)' }} />
            </View>

            {/* Layer 3 — corner marks, scanning beam, and hint text */}
            <View style={[StyleSheet.absoluteFillObject, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
              <View style={styles.barcodeFrame}>
                <View style={[styles.barcodeCorner, { top: -2, left: -2, borderTopWidth: 3, borderLeftWidth: 3 }]} />
                <View style={[styles.barcodeCorner, { top: -2, right: -2, borderTopWidth: 3, borderRightWidth: 3 }]} />
                <View style={[styles.barcodeCorner, { bottom: -2, left: -2, borderBottomWidth: 3, borderLeftWidth: 3 }]} />
                <View style={[styles.barcodeCorner, { bottom: -2, right: -2, borderBottomWidth: 3, borderRightWidth: 3 }]} />
                <Animated.View style={[styles.barcodeBeam, {
                  transform: [{ translateY: beamAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 156] }) }],
                  opacity:   beamAnim.interpolate({ inputRange: [0, 0.04, 0.96, 1], outputRange: [0, 1, 1, 0] }),
                }]} />
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.75)', marginTop: 18, fontSize: 13, fontWeight: '500' }}>
                Point at a barcode or QR code
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.75)', marginTop: 5, fontSize: 11 }}>
                UPC · EAN · Code128 supported
              </Text>
            </View>

            {/* Close button */}
            <TouchableOpacity
              style={{ position: 'absolute', top: 60, right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}
              onPress={() => { barcodeLockRef.current = false; setShowBarcodeScanner(false); setBarcodeScanned(false); setTimeout(() => setShowAdd(true), 300); }}
            >
              <Text style={{ color: 'white', fontSize: 18, lineHeight: 22 }}>✕</Text>
            </TouchableOpacity>

            {/* Brand */}
            <View style={{ position: 'absolute', bottom: 48, left: 0, right: 0, alignItems: 'center' }}>
              <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>powered by Open Food Facts</Text>
            </View>
          </View>
        )}

        {/* ── Here's what you missed ── */}
        <BottomSheet visible={missedOpen} onClose={() => setMissedOpen(false)}>
          {missedSummary && (
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.modalTitle, { textAlign: 'center', fontSize: 18 }]}>Here's what you missed</Text>
              <Text style={{ fontSize: 12, color: colors.textSub, textAlign: 'center', marginTop: 4, marginBottom: 16 }}>
                Since your last check-in
              </Text>

              {/* Three quick stats */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                {[
                  { n: missedSummary.goneBad.length,  label: 'went bad',      color: colors.goneBadText },
                  { n: missedSummary.usedCount,       label: 'used up',       color: colors.goneGoodText },
                  { n: missedSummary.expiring.length, label: 'expiring soon', color: badgeSoft.amber.text },
                ].map(s => (
                  <View key={s.label} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border }}>
                    <Text style={{ fontSize: 22, fontWeight: '700', color: s.color }}>{s.n}</Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>{s.label}</Text>
                  </View>
                ))}
              </View>

              {missedSummary.goneBad.length > 0 && (
                <View style={{ marginBottom: 14 }}>
                  <Text style={[styles.fieldLabel, { marginTop: 0 }]}>Moved to your food report</Text>
                  <Text style={{ fontSize: 13, color: colors.text, lineHeight: 19 }}>
                    {missedSummary.goneBad.slice(0, 6).join(', ')}
                    {missedSummary.goneBad.length > 6 ? ` and ${missedSummary.goneBad.length - 6} more` : ''}
                  </Text>
                </View>
              )}

              {missedSummary.expiring.length > 0 && (
                <View style={{ marginBottom: 6 }}>
                  <Text style={[styles.fieldLabel, { marginTop: 0 }]}>Use these next</Text>
                  {missedSummary.expiring.slice(0, 5).map(item => {
                    const d = getDaysLeft(item.expiryDate);
                    const b = getBadge(d, item.category);
                    return (
                      <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: colors.border }}>
                        <Text style={{ flex: 1, fontSize: 14, color: colors.text }}>{item.baseName}</Text>
                        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: badgeSoft[b].bg }}>
                          <Text style={{ fontSize: 12, fontWeight: '600', color: badgeSoft[b].text }}>{getExpiryText(d)}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                <TouchableOpacity
                  style={[styles.sfFooterBtn, { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }]}
                  onPress={() => setMissedOpen(false)}
                >
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textSub }}>Got it</Text>
                </TouchableOpacity>
                {missedSummary.expiring.length > 0 && (
                  <TouchableOpacity
                    style={[styles.sfFooterBtn, { flex: 2, backgroundColor: colors.btnPrimary }]}
                    onPress={() => { setMissedOpen(false); setTimeout(() => setShowExpiringDetail(true), 400); }}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '700', color: 'white' }}>See expiring soon</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={{ height: 16 }} />
            </ScrollView>
          )}
        </BottomSheet>

        {/* ── Expiring Detail ── */}
        <BottomSheet visible={showExpiringDetail} onClose={() => setShowExpiringDetail(false)}>
          <Text style={[styles.modalTitle, { textAlign: 'center', marginBottom: 12 }]}>Expiring Soon</Text>
          {isPremium ? (
            /* ── Good Bot CTA (moved here from the bottom of the inventory screen) ── */
            <TouchableOpacity
              style={[styles.goodBotBtn, { marginBottom: 0, shadowOpacity: 0, elevation: 0 }]}
              onPress={() => { setShowExpiringDetail(false); router.navigate('/(tabs)/goodbot' as any); }}
            >
              <View style={styles.goodBotLeft}>
                <View style={styles.goodBotAvatarWrap}>
                  <Ionicons name="sparkles" size={15} color="white" />
                </View>
                <View>
                  <Text style={styles.goodBotText}>Ask Good Bot what to make</Text>
                  <Text style={styles.goodBotSub}>{goodBotMsg()}</Text>
                </View>
              </View>
              <Text style={styles.goodBotArrow}>→</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => { setShowExpiringDetail(false); showPaywall(); }}
              style={{ backgroundColor: colors.btnPrimary, borderRadius: 12, padding: 12, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Ionicons name="sparkles" size={20} color="white" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: 'white' }}>Turn expiring food into recipes</Text>
                <Text style={{ fontSize: 11, color: 'white', marginTop: 2 }}>Good Bot creates meals from what you have — upgrade to Go Good+</Text>
              </View>
              <Text style={{ fontSize: 16, color: 'white' }}>›</Text>
            </TouchableOpacity>
          )}
          <View style={{ flexShrink: 1 }}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: TOP_FADE_H - 14 }}>
            {allExpiringSoon.length === 0 ? (
              <Text style={{ color: colors.textSub, textAlign: 'center', paddingVertical: 24 }}>Nothing expiring soon!</Text>
            ) : (
              [...allExpiringSoon].sort((a,b) => getDaysLeft(a.expiryDate) - getDaysLeft(b.expiryDate)).map(item => {
                const liveDays    = getDaysLeft(item.expiryDate);
                const liveBadge   = getBadge(liveDays, item.category);
                const liveExpires = getExpiryText(liveDays);
                return (
                <View key={item.id} style={{ paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{item.baseName}</Text>
                      <Text style={{ fontSize: 11, color: colors.textSub, marginTop: 2 }}>
                        {item.category.charAt(0).toUpperCase() + item.category.slice(1)} · {item.qty}
                      </Text>
                    </View>
                    <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: badgeSoft[liveBadge].bg }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: badgeSoft[liveBadge].text }}>{liveExpires}</Text>
                    </View>
                  </View>
                </View>
                );
              })
            )}
            <Text style={{ fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 10, lineHeight: 15 }}>Dates are the ones you set. Check the package and trust your senses.</Text>
            <View style={{ height: 20 }} />
          </ScrollView>
          {/* Items fade out as they slide up under the Good Bot bubble */}
          <TopFade color={colors.bg} />
          </View>
        </BottomSheet>

        {/* ── Save confirmation ── */}
        <BottomSheet visible={showSaveConfirm} onClose={() => setShowSaveConfirm(false)}>
          <Text style={styles.modalTitle}>Does everything look right?</Text>
          {lastSaved && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 14, padding: 14, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 0.5, borderColor: colors.border }}>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{lastSaved.baseName}</Text>
                <Text style={{ fontSize: 12, color: colors.textSub }}>
                  {lastSaved.category.charAt(0).toUpperCase() + lastSaved.category.slice(1)}
                  {lastSaved.foodCategory ? `  ·  ${lastSaved.foodCategory}` : ''}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textSub }}>
                  {lastSaved.expiryDate ? `Expires ${lastSaved.expiryDate}` : 'No expiry set'}{lastSaved.qty ? `  ·  ${lastSaved.qty}` : ''}
                </Text>
                {(lastSaved.protein > 0 || lastSaved.cal > 0) && (
                  <Text style={{ fontSize: 11, color: colors.textSub }}>
                    {[lastSaved.cal > 0 && `${lastSaved.cal} cal`, lastSaved.protein > 0 && `${lastSaved.protein}g protein`].filter(Boolean).join('  ·  ')}
                  </Text>
                )}
              </View>
            </View>
          )}
          <TouchableOpacity style={styles.addConfirmBtn} onPress={() => setShowSaveConfirm(false)}>
            <Text style={styles.addConfirmText}>Looks good</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.cancelBtn, { marginTop: 8 }]} onPress={() => {
            setShowSaveConfirm(false);
            if (lastSaved) setTimeout(() => openEdit(lastSaved), 350);
          }}>
            <Text style={styles.cancelText}>Edit this item</Text>
          </TouchableOpacity>
        </BottomSheet>

      </Animated.View>
    </View>
  );
}

function createStyles(c: ThemeColors, compact = false, isDark = false) { return StyleSheet.create({
  safeArea:              { flex: 1, backgroundColor: c.bg },
  container:             { flex: 1, backgroundColor: c.bg },
  blastWrap:             { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99 },
  blastEmoji:            { position: 'absolute', fontSize: 14 },
  toast:                 { position: 'absolute', bottom: 110, alignSelf: 'center', backgroundColor: c.btnPrimary, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, zIndex: 100 },
  toastBad:              { backgroundColor: '#C93A39' },
  toastText:             { color: 'white', fontSize: 11, fontWeight: '500' },

  // Header
  header:                { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, backgroundColor: c.bg },
  logo:                  { fontSize: 30, fontWeight: '700', color: c.brand, fontFamily: 'Fraunces_600SemiBold' },
  logoGreen:             { color: c.teal, fontFamily: 'Fraunces_600SemiBold' },
  menuBtn:               { width: 32, height: 32, justifyContent: 'center', gap: 5 },
  menuLine:              { width: 20, height: 1.5, backgroundColor: c.text, borderRadius: 999 },
  scanIconBtn:           { width: 34, height: 34, borderRadius: 17, backgroundColor: c.teal, alignItems: 'center', justifyContent: 'center', shadowColor: isDark ? '#8DB89A' : '#085041', shadowOffset: { width: 0, height: 5 }, shadowOpacity: isDark ? 0.25 : 0.18, shadowRadius: isDark ? 12 : 14, elevation: 6 },

  // Search
  searchRow:             { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  searchBar:             { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 0.5, borderColor: c.border, gap: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 4 },
  searchInput:           { flex: 1, fontSize: 14, color: c.text },

  // Tabs
  tabs:                  { flexDirection: 'row', marginHorizontal: 16, marginBottom: 10, padding: 4, borderRadius: 14, backgroundColor: c.surfaceAlt },
  tab:                   { flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center' },
  tabActive:             { backgroundColor: c.surface, ...raised(isDark) },
  tabText:               { fontSize: 13, fontWeight: '600', color: c.textSub },
  tabTextActive:         { color: c.text },


  // Sort bar
  sortBar:               { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 2, paddingBottom: 6 },
  sortBarLabel:          { flex: 1, fontSize: 13, color: c.textSub },
  useFirst:              { marginBottom: 14, paddingTop: 12, paddingHorizontal: 10, paddingBottom: 10, borderRadius: 20, borderWidth: 1, borderColor: isDark ? 'rgba(224,169,74,0.28)' : '#ECD9A3', backgroundColor: isDark ? 'rgba(224,169,74,0.14)' : '#FFF3D1' },
  useFirstHead:          { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingHorizontal: 4, marginBottom: 8 },
  useFirstTitle:         { fontSize: 20, lineHeight: 26, color: c.text, fontFamily: 'Fraunces_600SemiBold' },
  useFirstCount:         { fontSize: 13, color: c.amberText },
  useFirstBtn:           { minHeight: 46, marginTop: 2, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.btnPrimary },
  useFirstBtnText:       { fontSize: 15, fontWeight: '700', color: '#fff' },
  dateHeader:            { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingTop: 12, paddingBottom: 8 },
  dateHeaderText:        { fontSize: 15, fontWeight: '700', color: c.text },
  dateHeaderCount:       { fontSize: 13, color: c.textSub },
  undoBar:               { position: 'absolute', left: 16, right: 16, minHeight: 48, paddingLeft: 16, paddingRight: 6, borderRadius: 14, flexDirection: 'row', alignItems: 'center', backgroundColor: c.btnPrimary, zIndex: 101, elevation: 8 },
  undoText:              { flex: 1, fontSize: 14, color: c.btnPrimaryText },
  undoBtn:               { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  undoBtnText:           { fontSize: 14, fontWeight: '700', color: c.btnPrimaryText, textDecorationLine: 'underline' },
  sortFilterBtn:         { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, ...raised(isDark) },
  sortFilterBtnText:     { fontSize: 12, color: c.textSub, fontWeight: '600' },
  filterBadge:           { width: 16, height: 16, borderRadius: 8, backgroundColor: c.text, alignItems: 'center', justifyContent: 'center' },
  filterBadgeText:       { fontSize: 9, color: c.bg, fontWeight: '700' },

  // Items
  scroll:                { flex: 1, paddingHorizontal: 16 },
  // Same look as the shopping list's empty message
  emptyState:            { alignItems: 'center', paddingHorizontal: 24, paddingTop: 56 },
  snapCard:              { marginHorizontal: 16, marginTop: 8, marginBottom: 16, padding: 20, borderRadius: 20, backgroundColor: c.surface, alignItems: 'center' },
  snapIcon:              { width: 52, height: 52, borderRadius: 26, backgroundColor: c.teal, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  snapTitle:             { fontSize: 21, fontWeight: '700', color: c.text, fontFamily: 'Fraunces_600SemiBold', marginBottom: 6 },
  snapSub:               { fontSize: 14, color: c.textSub, textAlign: 'center', lineHeight: 21 },
  snapFree:              { fontSize: 13, fontWeight: '700', color: c.brand, marginTop: 10 },
  snapBtn:               { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: c.btnPrimary },
  snapBtnText:           { color: '#fff', fontSize: 16, fontWeight: '700' },
  snapLater:             { fontSize: 14, color: c.textSub, fontWeight: '600' },
  emptyTitle:            { fontSize: 20, fontWeight: '700', color: c.text, marginBottom: 8, fontFamily: 'Fraunces_600SemiBold' },
  emptySub:              { fontSize: 14, color: c.textSub, textAlign: 'center', lineHeight: 21 },

  // Flat sort — location mini-tag shown before each item in All view
  flatListNote:          { fontSize: 10, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase', paddingTop: 10, paddingBottom: 4 },

  // Location section (All tab tree — level 1)
  locationSection:       { marginBottom: 6 },
  locationHeader:        {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 11, paddingHorizontal: 10,
    marginBottom: 2,
    backgroundColor: c.surface,
    borderRadius: 12,
    borderLeftWidth: 3,
    borderWidth: 0.5,
    borderColor: c.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 4,
  },
  locationHeaderIcon:    { fontSize: 18 },
  locationHeaderText:    { fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  locationHeaderCount:   { fontSize: 11, fontWeight: '500' },
  locationContent:       { paddingLeft: 10 },

  // Category header (level 2 in All, level 1 in individual tabs)
  categoryHeader:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 20, paddingBottom: 10 },
  categoryHeaderNested:  { paddingTop: 14, paddingBottom: 8 },
  categoryHeaderCenter:  { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  categoryHeaderText:    { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.2 },
  categoryHeaderLine:    { flex: 1, height: 0.5 },
  categoryChevronCollapsed: { transform: [{ rotate: '-90deg' }] },
  categoryCountPill:     { minWidth: 18, height: 16, paddingHorizontal: 5, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  categoryHeaderCount:   { fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },

  // Item cards
  itemWrapMargin:        { height: 8 },
  itemCard:              { backgroundColor: c.surface, borderRadius: 16, borderWidth: 0.5, borderColor: c.border, shadowColor: '#000', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.16, shadowRadius: 14, elevation: 6 },
  itemCardExpanded:      { borderColor: c.borderStrong },
  itemMain:              { flexDirection: 'row', alignItems: 'center', padding: compact ? 10 : 14, gap: 12 },
  itemInfo:              { flex: 1 },
  itemBrand:             { fontSize: compact ? 8 : 10, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: c.textMuted, marginBottom: compact ? 1 : 2 },
  itemName:              { fontSize: 15, lineHeight: 20, fontWeight: '600', color: c.text },
  batchInline:           { fontSize: compact ? 9 : 11, fontWeight: '400', color: c.textMuted },
  itemQty:               { fontSize: 12, lineHeight: 16, color: c.textSub },
  itemRight:             { alignItems: 'flex-end', gap: compact ? 2 : 4, flexShrink: 0 },
  badge:                 { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText:             { fontSize: 12, fontWeight: '500' },

  // Item expanded
  itemDetail:            { paddingHorizontal: 10, paddingBottom: 10, gap: 8 },
  itemAction:            { flexGrow: 1, flexShrink: 1, minHeight: 44, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  // Good Bot CTA
  goodBotBtn:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.btnPrimary, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 30, shadowColor: '#000000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: isDark ? 0.12 : 0.18, shadowRadius: 6, elevation: 4, ...raisedGreen(isDark) },
  goodBotLeft:           { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goodBotAvatarWrap:     { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  goodBotText:           { color: 'white', fontSize: 12, fontWeight: '700' },
  goodBotSub:            { color: 'white', fontSize: 10, marginTop: 1 },
  goodBotArrow:          { color: 'white', fontSize: 16 },

  // Drawer
  drawerOverlay:         { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', zIndex: 50 },
  drawer:                { position: 'absolute', top: 0, left: 0, bottom: 0, width: 280, backgroundColor: c.drawerBg, paddingTop: 60, paddingHorizontal: 24, paddingBottom: 40 },
  drawerHeader:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 },
  drawerLogo:            { fontSize: 26, fontWeight: '700', color: c.brand, fontFamily: 'Fraunces_600SemiBold' },
  drawerLogoGreen:       { color: c.teal, fontFamily: 'Fraunces_600SemiBold' },
  drawerClose:           { width: 28, height: 28, borderRadius: 14, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  drawerCloseText:       { fontSize: 12, color: c.textSub },
  drawerSection:         { marginBottom: 28 },
  drawerSectionLabel:    { fontSize: 9, fontWeight: '600', color: c.textMuted, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  drawerItem:            { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 0.5, borderBottomColor: c.border },
  drawerItemIcon:        { fontSize: 18, width: 24, textAlign: 'center' },
  drawerItemText:        { flex: 1, fontSize: 14, color: c.text, fontWeight: '400' },
  drawerItemArrow:       { fontSize: 18, color: c.textMuted },
  proBadge:              { backgroundColor: c.goneGoodBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  proBadgeText:          { fontSize: 9, color: c.goneGoodText, fontWeight: '600' },
  logoutBtn:             { paddingVertical: 13, borderRadius: 12, backgroundColor: 'rgba(232,117,106,0.15)', alignItems: 'center', marginTop: 24 },
  logoutText:            { fontSize: 14, color: '#E8756A', fontWeight: '600' },
  drawerVersion:         { fontSize: 10, color: c.textMuted, textAlign: 'center', marginTop: 20 },

  // Modals
  modalTitle:            { fontSize: 16, fontWeight: '600', color: c.brand },
  fieldLabel:            { fontSize: 10, fontWeight: '600', color: c.textSub, textTransform: 'uppercase', letterSpacing: 1, marginTop: 10, marginBottom: 4 },
  input:                 { backgroundColor: c.inputBg, borderWidth: 1, borderColor: c.inputBorder, borderRadius: 10, padding: 11, fontSize: 14, color: c.inputText },
  inputError:            { borderColor: '#E0574A' },
  fieldError:            { fontSize: 11, color: c.dangerText, marginTop: 4, lineHeight: 15 },
  inputNudge:            { borderColor: '#D69A2D' },
  fieldNudge:            { fontSize: 11, color: c.amberText, marginTop: 4, lineHeight: 15 },
  sfGroupRow:            { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sfRowLabel:            { width: 78, fontSize: 12, fontWeight: '600' },
  sfChip:                { flex: 1, minHeight: 40, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', ...raised(isDark) },
  sfChipText:            { fontSize: 12, fontWeight: '600' },
  sfSection:             { borderTopWidth: 0.5 },
  sfSectionHeader:       { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  sfSectionTitle:        { fontSize: 14, fontWeight: '600' },
  sfSectionSummary:      { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '500', marginLeft: 12 },
  sfFooterBtn:           { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', ...raised(isDark, 'md') },
  scanRow:               { flexDirection: 'row', gap: 8, marginTop: 2 },
  addTiles:              { flexDirection: 'row', gap: 10, marginTop: 4 },
  addTile:               { flex: 1, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center' },
  addTileIcon:           { width: 42, height: 42, borderRadius: 21, backgroundColor: c.chipBg, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  addTileTitle:          { fontSize: 13, fontWeight: '700', color: c.text, textAlign: 'center' },
  addTileSub:            { fontSize: 11, color: c.textSub, textAlign: 'center', marginTop: 3, lineHeight: 14 },
  addTileBadge:          { position: 'absolute', top: 6, right: 6, backgroundColor: c.chipBg, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  addTileBadgeText:      { fontSize: 9, fontWeight: '800', color: c.brand, letterSpacing: 0.4 },
  barcodeRow:            { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, marginTop: 14 },
  scanSlimRow:           { flexDirection: 'row', gap: 8, marginBottom: 12 },
  scanSlim:              { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 12, backgroundColor: c.chipBg },
  scanSlimMain:          { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingLeft: 8 },
  scanSlimDivider:       { width: StyleSheet.hairlineWidth, backgroundColor: c.brand, opacity: 0.25, marginVertical: 8 },
  scanSlimSide:          { width: 38, alignItems: 'center', justifyContent: 'center' },
  scanSlimText:          { fontSize: 13, fontWeight: '700', color: c.brand },
  scanSlimBadge:         { fontSize: 9, fontWeight: '800', color: c.brand, opacity: 0.7, letterSpacing: 0.4 },
  scanSlimIcon:          { width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.chipBg },
  nameInput:             { fontSize: 17, paddingVertical: 14 },
  pillRow:               { flexDirection: 'row', gap: 8, marginTop: 12 },
  pill:                  { flex: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 10, borderWidth: 1.5, borderColor: 'transparent' },
  pillLabel:             { fontSize: 10.5, fontWeight: '600', color: c.textMuted, marginBottom: 2 },
  pillValue:             { fontSize: 14, fontWeight: '700', color: c.text, flexShrink: 1 },
  pillPanel:             { marginTop: 10, padding: 12, borderRadius: 16 },
  addFromPhotos:         { fontSize: 12, fontWeight: '600', color: c.brand },
  orRow:                 { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 10 },
  orLine:                { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  orText:                { fontSize: 12, fontWeight: '600', color: c.textMuted },
  expiryCard:            { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingVertical: 10, paddingLeft: 14, paddingRight: 6 },
  expiryDateText:        { fontSize: 16, fontWeight: '700', color: c.text },
  expiryRel:             { fontSize: 12, fontWeight: '500', color: c.textSub },
  expiryIconBtn:         { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  // Add / Edit form — same look as the shopping list's Add item sheet
  sheetTitle:            { fontSize: 18, fontWeight: '700', color: c.text, fontFamily: 'Fraunces_600SemiBold', marginBottom: 14 },
  formLabel:             { fontSize: 12, fontWeight: '600', color: c.textSub, marginBottom: 6 },
  formInput:             { backgroundColor: c.inputBg, borderWidth: 1, borderColor: c.inputBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: c.inputText },
  formChip:              { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, ...raised(isDark) },
  formChipText:          { fontSize: 13, fontWeight: '600', color: c.textSub, maxWidth: 160 },
  stepRow:               { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn:               { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', ...raised(isDark) },
  stepText:              { fontSize: 22, fontWeight: '500', color: c.text, lineHeight: 26 },
  stepInput:             { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600' },
  segment:               { flexDirection: 'row', borderRadius: 14, padding: 4, backgroundColor: c.surfaceAlt },
  segmentBtn:            { flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center' },
  segmentText:           { fontSize: 13, fontWeight: '600' },
  moreToggle:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, marginTop: 6 },
  moreToggleText:        { fontSize: 13, fontWeight: '600', color: c.textSub },
  macroLabel:            { fontSize: 10, color: c.textMuted, textAlign: 'center', marginTop: 4 },
  scanBtn:               { flex: 1, backgroundColor: c.btnPrimary, paddingHorizontal: 10, paddingVertical: 11, borderRadius: 12, alignItems: 'center', ...raisedGreen(isDark, 'sm') },
  scanBtnBarcode:        { backgroundColor: c.btnPrimary },
  scanBtnText:           { color: 'white', fontSize: 13, fontWeight: '700' },
  scanHint:              { fontSize: 10, color: c.textMuted, textAlign: 'center', marginBottom: 14 },
  barcodeFrame:          { width: 280, height: 160, borderRadius: 12, position: 'relative' },
  barcodeCorner:         { position: 'absolute', width: 24, height: 24, borderColor: '#5DCAA5', borderRadius: 2 },
  categoryRow:           { flexDirection: 'row', gap: 6, marginTop: 4 },
  categoryBtn:           { flex: 1, padding: 8, borderRadius: 100, backgroundColor: c.bg, borderWidth: 0.5, borderColor: c.border, alignItems: 'center', ...raised(isDark) },
  categoryBtnActive:     { backgroundColor: c.btnPrimary, borderColor: c.btnPrimary },
  categoryBtnText:       { fontSize: 10, fontWeight: '500', color: c.textSub },
  categoryBtnTextActive: { color: 'white' },
  addConfirmBtn:         { backgroundColor: c.btnPrimary, paddingVertical: 14, borderRadius: 14, alignItems: 'center', marginTop: 12, ...raisedGreen(isDark) },
  addConfirmText:        { color: 'white', fontSize: 15, fontWeight: '700' },
  cancelBtn:             { alignItems: 'center', padding: 10 },
  cancelText:            { fontSize: 13, color: c.textMuted },

  // Overlays
  successOverlay:        { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  successCircle:         { width: 88, height: 88, borderRadius: 44, backgroundColor: c.teal, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18, shadowRadius: 16, elevation: 10 },
  barcodeBeam:           { position: 'absolute', left: 4, right: 4, height: 2, backgroundColor: '#5DCAA5', shadowColor: '#5DCAA5', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 5 },

  // Scan loading overlay
  scanOverlay:           { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,80,65,0.96)', alignItems: 'center', justifyContent: 'center', gap: 16, zIndex: 10 },
  scanRing:              { position: 'absolute', width: 160, height: 160, borderRadius: 80, borderWidth: 2, borderColor: '#5DCAA5' },
  scanEmojiLarge:        { fontSize: 64, textAlign: 'center' },
  scanLoadingLabel:      { fontSize: 14, color: 'rgba(255,255,255,0.6)', letterSpacing: 0.5 },
  scanFoundCheck:        { fontSize: 36, color: '#5DCAA5', textAlign: 'center' },
  scanFoundName:         { fontSize: 16, color: 'white', fontWeight: '600', textAlign: 'center', paddingHorizontal: 24 },
  scanNotFoundText:      { fontSize: 14, color: '#E8756A', textAlign: 'center' },
}); }
