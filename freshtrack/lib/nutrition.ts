import { convertQuantity } from '@/lib/units';

export type RecipeMacros = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

const USDA_KEY = process.env.EXPO_PUBLIC_USDA_API_KEY ?? 'DEMO_KEY';
const USDA_SEARCH = 'https://api.nal.usda.gov/fdc/v1/foods/search';

const SKIP_NAMES = new Set([
  'water',
  'ice',
  'salt',
  'black pepper',
  'salt and pepper',
  'cooking spray',
]);

const COUNT_GRAMS: { match: string; grams: number }[] = [
  { match: 'chicken breast', grams: 174 },
  { match: 'chicken thigh', grams: 110 },
  { match: 'chicken', grams: 120 },
  { match: 'egg', grams: 50 },
  { match: 'bagel', grams: 95 },
  { match: 'bread', grams: 28 },
  { match: 'tortilla', grams: 45 },
  { match: 'onion', grams: 110 },
  { match: 'garlic', grams: 3 },
  { match: 'clove', grams: 3 },
  { match: 'banana', grams: 118 },
  { match: 'carrot', grams: 61 },
  { match: 'tomato', grams: 123 },
  { match: 'potato', grams: 170 },
  { match: 'lemon', grams: 84 },
  { match: 'lime', grams: 67 },
  { match: 'avocado', grams: 150 },
  { match: 'apple', grams: 182 },
];

const DENSITY_G_PER_ML: { match: string; density: number }[] = [
  { match: 'honey', density: 1.42 },
  { match: 'olive oil', density: 0.91 },
  { match: 'vegetable oil', density: 0.91 },
  { match: 'canola', density: 0.91 },
  { match: 'oil', density: 0.91 },
  { match: 'butter', density: 0.91 },
  { match: 'ghee', density: 0.91 },
  { match: 'flour', density: 0.53 },
  { match: 'sugar', density: 0.85 },
  { match: 'rice', density: 0.85 },
  { match: 'milk', density: 1.03 },
  { match: 'cream', density: 1.01 },
  { match: 'yogurt', density: 1.03 },
  { match: 'stock', density: 1.01 },
  { match: 'broth', density: 1.01 },
  { match: 'juice', density: 1.04 },
  { match: 'soy sauce', density: 1.15 },
];

type UsdaNutrient = {
  nutrientNumber?: string;
  unitName?: string;
  value?: number;
};

type UsdaFood = {
  description?: string;
  foodNutrients?: UsdaNutrient[];
};

type CookingAdjustment = {
  extraOilG: number;
  fatRetain: number;
  note: string;
};

const usdaCache = new Map<string, UsdaFood | null>();
let usdaRateLimited = false;

function parseQty(value: string) {
  const n = Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function roundMacros(value: RecipeMacros): RecipeMacros {
  const round = (n: number | null, digits: number) =>
    n === null ? null : Math.round(n * 10 ** digits) / 10 ** digits;
  return {
    calories: round(value.calories, 0),
    proteinG: round(value.proteinG, 1),
    carbsG: round(value.carbsG, 1),
    fatG: round(value.fatG, 1),
  };
}

export function emptyMacros(): RecipeMacros {
  return { calories: null, proteinG: null, carbsG: null, fatG: null };
}

export function macrosAreBlank(value: RecipeMacros) {
  return (
    value.calories === null &&
    value.proteinG === null &&
    value.carbsG === null &&
    value.fatG === null
  );
}

export function scaleMacros(macros: RecipeMacros, factor: number): RecipeMacros {
  const scale = (n: number | null) => (n === null ? null : n * factor);
  return roundMacros({
    calories: scale(macros.calories),
    proteinG: scale(macros.proteinG),
    carbsG: scale(macros.carbsG),
    fatG: scale(macros.fatG),
  });
}

export function formatMacros(macros: RecipeMacros) {
  if (macrosAreBlank(macros)) {
    return null;
  }
  const part = (n: number | null, suffix: string) =>
    n === null ? null : `${n}${suffix}`;
  return [
    part(macros.calories, ' kcal'),
    part(macros.proteinG, 'g protein'),
    part(macros.carbsG, 'g carbs'),
    part(macros.fatG, 'g fat'),
  ]
    .filter(Boolean)
    .join(' · ');
}

function keyName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function nameMatches(key: string, match: string) {
  if (key === match) {
    return true;
  }
  if (match.includes(' ')) {
    return key.includes(match);
  }
  return key.split(' ').some((word) => word === match || word === `${match}s`);
}

function lookupTable<T extends { match: string }>(name: string, rows: T[]): T | undefined {
  const key = keyName(name);
  return rows
    .filter((row) => nameMatches(key, row.match))
    .sort((a, b) => b.match.length - a.match.length)[0];
}

type Per100 = {
  match: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

const LOCAL_PER_100: Per100[] = [
  { match: 'olive oil', calories: 884, proteinG: 0, carbsG: 0, fatG: 100 },
  { match: 'vegetable oil', calories: 884, proteinG: 0, carbsG: 0, fatG: 100 },
  { match: 'canola oil', calories: 884, proteinG: 0, carbsG: 0, fatG: 100 },
  { match: 'sesame oil', calories: 884, proteinG: 0, carbsG: 0, fatG: 100 },
  { match: 'oil', calories: 884, proteinG: 0, carbsG: 0, fatG: 100 },
  { match: 'butter', calories: 717, proteinG: 0.9, carbsG: 0.1, fatG: 81 },
  { match: 'ghee', calories: 876, proteinG: 0.3, carbsG: 0, fatG: 99.5 },
  { match: 'chicken breast', calories: 120, proteinG: 22.5, carbsG: 0, fatG: 2.6 },
  { match: 'chicken thigh', calories: 177, proteinG: 17.3, carbsG: 0, fatG: 11.2 },
  { match: 'chicken', calories: 215, proteinG: 18.6, carbsG: 0, fatG: 15.1 },
  { match: 'turkey', calories: 157, proteinG: 21.6, carbsG: 0, fatG: 7.7 },
  { match: 'beef', calories: 250, proteinG: 17.2, carbsG: 0, fatG: 20 },
  { match: 'steak', calories: 271, proteinG: 25, carbsG: 0, fatG: 19 },
  { match: 'pork', calories: 242, proteinG: 16.9, carbsG: 0, fatG: 19.2 },
  { match: 'bacon', calories: 541, proteinG: 37, carbsG: 1.4, fatG: 42 },
  { match: 'ham', calories: 145, proteinG: 21, carbsG: 1.5, fatG: 5.5 },
  { match: 'lamb', calories: 282, proteinG: 16.6, carbsG: 0, fatG: 23.4 },
  { match: 'salmon', calories: 208, proteinG: 20.4, carbsG: 0, fatG: 13.4 },
  { match: 'tuna', calories: 132, proteinG: 28, carbsG: 0, fatG: 1.3 },
  { match: 'shrimp', calories: 99, proteinG: 24, carbsG: 0.2, fatG: 0.3 },
  { match: 'prawn', calories: 99, proteinG: 24, carbsG: 0.2, fatG: 0.3 },
  { match: 'cod', calories: 82, proteinG: 18, carbsG: 0, fatG: 0.7 },
  { match: 'fish', calories: 119, proteinG: 20, carbsG: 0, fatG: 4 },
  { match: 'egg', calories: 143, proteinG: 13, carbsG: 1.1, fatG: 9.5 },
  { match: 'milk', calories: 61, proteinG: 3.2, carbsG: 4.8, fatG: 3.3 },
  { match: 'cream', calories: 340, proteinG: 2.8, carbsG: 2.8, fatG: 36 },
  { match: 'yogurt', calories: 61, proteinG: 3.5, carbsG: 4.7, fatG: 3.3 },
  { match: 'cheese', calories: 402, proteinG: 25, carbsG: 1.3, fatG: 33 },
  { match: 'parmesan', calories: 431, proteinG: 38, carbsG: 4.1, fatG: 29 },
  { match: 'flour', calories: 364, proteinG: 10, carbsG: 76, fatG: 1 },
  { match: 'sugar', calories: 387, proteinG: 0, carbsG: 100, fatG: 0 },
  { match: 'honey', calories: 304, proteinG: 0.3, carbsG: 82, fatG: 0 },
  { match: 'rice', calories: 365, proteinG: 7.1, carbsG: 80, fatG: 0.7 },
  { match: 'pasta', calories: 371, proteinG: 13, carbsG: 75, fatG: 1.5 },
  { match: 'spaghetti', calories: 371, proteinG: 13, carbsG: 75, fatG: 1.5 },
  { match: 'noodle', calories: 384, proteinG: 14, carbsG: 71, fatG: 4.5 },
  { match: 'bread', calories: 265, proteinG: 9, carbsG: 49, fatG: 3.2 },
  { match: 'tortilla', calories: 312, proteinG: 8, carbsG: 52, fatG: 7 },
  { match: 'potato', calories: 77, proteinG: 2, carbsG: 17, fatG: 0.1 },
  { match: 'onion', calories: 40, proteinG: 1.1, carbsG: 9.3, fatG: 0.1 },
  { match: 'garlic', calories: 149, proteinG: 6.4, carbsG: 33, fatG: 0.5 },
  { match: 'tomato', calories: 18, proteinG: 0.9, carbsG: 3.9, fatG: 0.2 },
  { match: 'carrot', calories: 41, proteinG: 0.9, carbsG: 10, fatG: 0.2 },
  { match: 'celery', calories: 16, proteinG: 0.7, carbsG: 3, fatG: 0.2 },
  { match: 'pepper', calories: 31, proteinG: 1, carbsG: 6, fatG: 0.3 },
  { match: 'bell pepper', calories: 31, proteinG: 1, carbsG: 6, fatG: 0.3 },
  { match: 'spinach', calories: 23, proteinG: 2.9, carbsG: 3.6, fatG: 0.4 },
  { match: 'lettuce', calories: 15, proteinG: 1.4, carbsG: 2.9, fatG: 0.2 },
  { match: 'broccoli', calories: 34, proteinG: 2.8, carbsG: 7, fatG: 0.4 },
  { match: 'mushroom', calories: 22, proteinG: 3.1, carbsG: 3.3, fatG: 0.3 },
  { match: 'avocado', calories: 160, proteinG: 2, carbsG: 8.5, fatG: 15 },
  { match: 'lemon', calories: 29, proteinG: 1.1, carbsG: 9.3, fatG: 0.3 },
  { match: 'lime', calories: 30, proteinG: 0.7, carbsG: 11, fatG: 0.2 },
  { match: 'apple', calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 },
  { match: 'banana', calories: 89, proteinG: 1.1, carbsG: 23, fatG: 0.3 },
  { match: 'ginger', calories: 80, proteinG: 1.8, carbsG: 18, fatG: 0.8 },
  { match: 'soy sauce', calories: 53, proteinG: 8.1, carbsG: 4.9, fatG: 0.1 },
  { match: 'vinegar', calories: 18, proteinG: 0, carbsG: 0.9, fatG: 0 },
  { match: 'ketchup', calories: 112, proteinG: 1.3, carbsG: 26, fatG: 0.2 },
  { match: 'mustard', calories: 66, proteinG: 4.4, carbsG: 5.8, fatG: 3.3 },
  { match: 'mayonnaise', calories: 680, proteinG: 1, carbsG: 0.6, fatG: 75 },
  { match: 'peanut butter', calories: 588, proteinG: 25, carbsG: 20, fatG: 50 },
  { match: 'peanut', calories: 567, proteinG: 26, carbsG: 16, fatG: 49 },
  { match: 'almond', calories: 579, proteinG: 21, carbsG: 22, fatG: 50 },
  { match: 'walnut', calories: 654, proteinG: 15, carbsG: 14, fatG: 65 },
  { match: 'bean', calories: 347, proteinG: 21, carbsG: 63, fatG: 1.2 },
  { match: 'lentil', calories: 352, proteinG: 25, carbsG: 63, fatG: 1.1 },
  { match: 'chickpea', calories: 364, proteinG: 19, carbsG: 61, fatG: 6 },
  { match: 'tofu', calories: 76, proteinG: 8, carbsG: 1.9, fatG: 4.8 },
  { match: 'stock', calories: 5, proteinG: 0.4, carbsG: 0.5, fatG: 0.2 },
  { match: 'broth', calories: 5, proteinG: 0.4, carbsG: 0.5, fatG: 0.2 },
  { match: 'coconut milk', calories: 197, proteinG: 2, carbsG: 3, fatG: 21 },
  { match: 'coconut', calories: 354, proteinG: 3.3, carbsG: 15, fatG: 33 },
  { match: 'chocolate', calories: 546, proteinG: 4.9, carbsG: 61, fatG: 31 },
  { match: 'cocoa', calories: 228, proteinG: 20, carbsG: 58, fatG: 14 },
  { match: 'corn', calories: 86, proteinG: 3.3, carbsG: 19, fatG: 1.2 },
  { match: 'oat', calories: 389, proteinG: 17, carbsG: 66, fatG: 7 },
  { match: 'yogurt', calories: 61, proteinG: 3.5, carbsG: 4.7, fatG: 3.3 },
];

function localNutrients(name: string): Per100 | undefined {
  return lookupTable(name, LOCAL_PER_100);
}

function addPer100(row: Per100, grams: number) {
  const factor = grams / 100;
  return {
    calories: row.calories * factor,
    proteinG: row.proteinG * factor,
    carbsG: row.carbsG * factor,
    fatG: row.fatG * factor,
  };
}

function skipIngredient(name: string) {
  return SKIP_NAMES.has(keyName(name));
}

function gramsForLine(name: string, quantity: string, unit: string) {
  const qty = parseQty(quantity);
  if (qty <= 0) {
    return 0;
  }
  const asGrams = convertQuantity(qty, unit, 'g');
  if (asGrams !== null) {
    return asGrams;
  }
  const asMl = convertQuantity(qty, unit, 'ml');
  if (asMl !== null) {
    const density = lookupTable(name, DENSITY_G_PER_ML)?.density ?? 1;
    return asMl * density;
  }
  const count = lookupTable(name, COUNT_GRAMS);
  if (count) {
    return qty * count.grams;
  }
  return qty * 28;
}

function nutrientValue(food: UsdaFood, number: string) {
  const hit = (food.foodNutrients ?? []).find((row) => row.nutrientNumber === number);
  return typeof hit?.value === 'number' ? hit.value : 0;
}

function pickFood(query: string, foods: UsdaFood[]) {
  const q = query.toLowerCase();
  const ranked = foods.filter((food) => {
    const d = (food.description ?? '').toLowerCase();
    if (!q.includes('white') && d.includes('egg white')) {
      return false;
    }
    return Boolean(d);
  });
  return (
    ranked.find((food) => {
      const d = (food.description ?? '').toLowerCase();
      return d.includes('raw') || d.includes('whole') || d.startsWith(q);
    }) ??
    ranked[0] ??
    foods[0]
  );
}

async function searchUsda(name: string): Promise<UsdaFood | null> {
  if (usdaRateLimited) {
    return null;
  }
  const query = name.trim() || 'food';
  const cacheKey = keyName(query);
  if (usdaCache.has(cacheKey)) {
    return usdaCache.get(cacheKey) ?? null;
  }
  const url = new URL(USDA_SEARCH);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', '5');
  url.searchParams.set('api_key', USDA_KEY);
  url.searchParams.append('dataType', 'SR Legacy');
  url.searchParams.append('dataType', 'Foundation');
  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch {
    return null;
  }
  if (res.status === 429) {
    usdaRateLimited = true;
    return null;
  }
  if (!res.ok) {
    return null;
  }
  const body = (await res.json()) as { foods?: UsdaFood[] };
  const foods = body.foods ?? [];
  const picked = foods.length === 0 ? null : pickFood(query, foods);
  usdaCache.set(cacheKey, picked);
  return picked;
}

function hasCookingFat(ingredients: { name: string }[]) {
  return ingredients.some((line) => {
    const key = keyName(line.name);
    return (
      key.includes('oil') ||
      key.includes('butter') ||
      key.includes('ghee') ||
      key.includes('lard') ||
      key.includes('shortening')
    );
  });
}

export function cookingAdjustment(
  notes: string | undefined,
  ingredients: { name: string }[],
): CookingAdjustment {
  const text = (notes ?? '').toLowerCase();
  const fatListed = hasCookingFat(ingredients);
  if (/deep[-\s]?fry|deep fried/.test(text)) {
    return {
      extraOilG: fatListed ? 8 : 21,
      fatRetain: 1,
      note: 'Deep-fry: extra oil absorbed in the food.',
    };
  }
  if (/\bfried\b|pan[-\s]?fry|shallow[-\s]?fry/.test(text)) {
    return {
      extraOilG: fatListed ? 4 : 14,
      fatRetain: 1,
      note: 'Pan-fry: added cooking oil if the pan needs fat.',
    };
  }
  if (/saut[eé]|stir[-\s]?fry/.test(text)) {
    return {
      extraOilG: fatListed ? 0 : 10,
      fatRetain: 1,
      note: fatListed
        ? 'Sauté/stir-fry: using the oil already listed.'
        : 'Sauté/stir-fry: added a little pan oil.',
    };
  }
  if (/grill|broil|barbecue|\bbbq\b/.test(text)) {
    return {
      extraOilG: 0,
      fatRetain: 0.82,
      note: 'Grill/broil: some fat drips off.',
    };
  }
  if (/roast|baked|bake\b/.test(text)) {
    return {
      extraOilG: 0,
      fatRetain: 0.92,
      note: 'Roast/bake: a little fat renders out.',
    };
  }
  if (/boil|poach|steam|simmer/.test(text)) {
    return {
      extraOilG: 0,
      fatRetain: 1,
      note: 'Moist heat: calories stay with the ingredients (water is not counted).',
    };
  }
  return {
    extraOilG: 0,
    fatRetain: 1,
    note: 'Sum of ingredient amounts. No extra cooking-fat change detected.',
  };
}

export async function ensureRecipeMacros<
  T extends {
    servings: number;
    notes?: string;
    calories: string;
    proteinG: string;
    carbsG: string;
    fatG: string;
    ingredients: { name: string; quantity: string; unit: string }[];
  },
>(draft: T): Promise<T> {
  if (draft.calories || draft.proteinG || draft.carbsG || draft.fatG) {
    return draft;
  }
  const macros = await estimateRecipeMacros(draft).catch(() => emptyMacros());
  if (macrosAreBlank(macros)) {
    return draft;
  }
  return {
    ...draft,
    calories: macros.calories === null ? '' : String(macros.calories),
    proteinG: macros.proteinG === null ? '' : String(macros.proteinG),
    carbsG: macros.carbsG === null ? '' : String(macros.carbsG),
    fatG: macros.fatG === null ? '' : String(macros.fatG),
  };
}

export async function estimateRecipeMacros(input: {
  servings: number;
  notes?: string;
  ingredients: { name: string; quantity: string; unit: string }[];
}): Promise<RecipeMacros> {
  const servings = input.servings > 0 ? input.servings : 1;
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let matched = 0;

  for (const line of input.ingredients) {
    if (!line.name.trim() || skipIngredient(line.name)) {
      continue;
    }
    const grams = gramsForLine(line.name, line.quantity, line.unit);
    if (grams <= 0) {
      continue;
    }
    const local = localNutrients(line.name);
    if (local) {
      const added = addPer100(local, grams);
      calories += added.calories;
      proteinG += added.proteinG;
      carbsG += added.carbsG;
      fatG += added.fatG;
      matched += 1;
      continue;
    }
    const food = await searchUsda(line.name);
    if (!food) {
      continue;
    }
    const factor = grams / 100;
    calories += nutrientValue(food, '208') * factor;
    proteinG += nutrientValue(food, '203') * factor;
    carbsG += nutrientValue(food, '205') * factor;
    fatG += nutrientValue(food, '204') * factor;
    matched += 1;
  }

  if (matched === 0) {
    return emptyMacros();
  }

  const method = cookingAdjustment(input.notes, input.ingredients);
  if (method.extraOilG > 0) {
    fatG += method.extraOilG;
    calories += method.extraOilG * 8.84;
  }
  if (method.fatRetain < 1) {
    const lost = fatG * (1 - method.fatRetain);
    fatG -= lost;
    calories -= lost * 9;
  }

  return roundMacros({
    calories: calories / servings,
    proteinG: proteinG / servings,
    carbsG: carbsG / servings,
    fatG: fatG / servings,
  });
}
