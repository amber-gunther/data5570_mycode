import { UNIT_CHOICES } from '@/lib/units';
import type { RecipeDraft } from '@/store/recipesSlice';

const MEALDB = 'https://www.themealdb.com/api/json/v1/1';

export type MealSearchHit = {
  id: string;
  title: string;
  category: string;
  area: string;
  ingredients: string;
};

export const MEAT_FILTERS = [
  'Any',
  'Chicken',
  'Beef',
  'Pork',
  'Lamb',
  'Goat',
  'Seafood',
  'No meat',
] as const;

export type MealFilters = {
  query: string;
  meat: string;
  category: string;
  area: string;
};

const MEAT_WORDS: Record<string, string[]> = {
  Chicken: ['chicken', 'turkey'],
  Beef: ['beef', 'steak', 'brisket', 'veal'],
  Pork: ['pork', 'bacon', 'ham', 'sausage'],
  Lamb: ['lamb', 'mutton'],
  Goat: ['goat'],
  Seafood: [
    'fish',
    'salmon',
    'tuna',
    'shrimp',
    'prawn',
    'cod',
    'crab',
    'lobster',
    'anchovy',
    'sardine',
    'mussel',
    'clam',
    'squid',
    'haddock',
  ],
};

const ALL_MEAT_WORDS = Object.values(MEAT_WORDS).flat();

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

type MealDbMeal = {
  idMeal?: string;
  strMeal?: string;
  strCategory?: string;
  strArea?: string;
  strCountry?: string;
  strInstructions?: string;
  [key: string]: string | undefined;
};

let catalogPromise: Promise<MealSearchHit[]> | null = null;
const mealCache = new Map<string, MealDbMeal>();

const UNICODE_FRACTION: Record<string, number> = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

const UNIT_ALIASES: Record<string, string> = {
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tsp: 'tsp',
  tsps: 'tsp',
  tablespoon: 'Tbsp',
  tablespoons: 'Tbsp',
  tbsp: 'Tbsp',
  tbsps: 'Tbsp',
  tbs: 'Tbsp',
  cup: 'cup',
  cups: 'cup',
  ounce: 'oz',
  ounces: 'oz',
  oz: 'oz',
  pound: 'lb',
  pounds: 'lb',
  lb: 'lb',
  lbs: 'lb',
  gram: 'g',
  grams: 'g',
  g: 'g',
  gallon: 'gallon',
  gallons: 'gallon',
  slice: 'slices',
  slices: 'slices',
  each: 'each',
  count: 'count',
};

const UNIT_SET = new Set(UNIT_CHOICES.map((unit) => unit.toLowerCase()));

function fractionValue(text: string) {
  const parts = text.trim().split(/\s+/);
  let total = 0;
  for (const part of parts) {
    if (UNICODE_FRACTION[part] !== undefined) {
      total += UNICODE_FRACTION[part];
      continue;
    }
    const mixed = part.match(/^(\d+)\/(\d+)$/);
    if (mixed) {
      total += Number(mixed[1]) / Number(mixed[2]);
      continue;
    }
    const n = Number(part);
    if (Number.isFinite(n)) {
      total += n;
      continue;
    }
    return null;
  }
  return total > 0 ? total : null;
}

export function parseMeasure(measure: string): { quantity: string; unit: string } {
  const cleaned = measure.replace(/[()]/g, ' ').replace(/-/g, ' ').trim();
  if (!cleaned) {
    return { quantity: '1', unit: 'each' };
  }
  const tokens = cleaned.split(/\s+/);
  let qtyEnd = 0;
  while (qtyEnd < tokens.length && fractionValue(tokens[qtyEnd]) !== null) {
    qtyEnd += 1;
  }
  const qtyText = tokens.slice(0, qtyEnd).join(' ');
  const rest = tokens.slice(qtyEnd);
  const amount = fractionValue(qtyText);
  const quantity = amount !== null ? String(Math.round(amount * 100) / 100) : '1';
  const unitToken = (rest[0] ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const mapped = UNIT_ALIASES[unitToken];
  if (mapped && UNIT_SET.has(mapped.toLowerCase())) {
    return { quantity, unit: mapped };
  }
  if (unitToken === 'kg' || unitToken === 'kilogram' || unitToken === 'kilograms') {
    return { quantity: String(Math.round(Number(quantity) * 1000)), unit: 'g' };
  }
  return { quantity, unit: 'each' };
}

function ingredientsFromMeal(meal: MealDbMeal) {
  const lines: { name: string; quantity: string; unit: string }[] = [];
  for (let i = 1; i <= 20; i += 1) {
    const name = (meal[`strIngredient${i}`] ?? '').trim();
    if (!name) {
      continue;
    }
    const { quantity, unit } = parseMeasure(meal[`strMeasure${i}`] ?? '');
    lines.push({ name, quantity, unit });
  }
  return lines;
}

function mealToDraft(meal: MealDbMeal): RecipeDraft {
  return {
    title: (meal.strMeal ?? '').trim(),
    notes: (meal.strInstructions ?? '').trim(),
    servings: 4,
    calories: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    ingredients: ingredientsFromMeal(meal),
  };
}

async function mealDbJson(path: string) {
  const response = await fetch(`${MEALDB}/${path}`);
  if (!response.ok) {
    throw new Error('Recipe search is unavailable right now.');
  }
  return response.json() as Promise<{ meals: MealDbMeal[] | null }>;
}

function ingredientBlob(meal: MealDbMeal) {
  const names: string[] = [];
  for (let i = 1; i <= 20; i += 1) {
    const name = (meal[`strIngredient${i}`] ?? '').trim().toLowerCase();
    if (name) {
      names.push(name);
    }
  }
  return names.join(' | ');
}

function hitFromMeal(meal: MealDbMeal): MealSearchHit | null {
  const id = (meal.idMeal ?? '').trim();
  const title = (meal.strMeal ?? '').trim();
  if (!id || !title) {
    return null;
  }
  mealCache.set(id, meal);
  return {
    id,
    title,
    category: (meal.strCategory ?? '').trim(),
    area: (meal.strArea || meal.strCountry || '').trim(),
    ingredients: ingredientBlob(meal),
  };
}

function hasWord(haystack: string, word: string) {
  return haystack.split(/[^a-z0-9]+/).includes(word);
}

function matchesMeat(hit: MealSearchHit, meat: string) {
  if (!meat || meat === 'Any') {
    return true;
  }
  const blob = `${hit.title.toLowerCase()} | ${hit.ingredients} | ${hit.category.toLowerCase()}`;
  if (meat === 'No meat') {
    return ALL_MEAT_WORDS.every((word) => !hasWord(blob, word));
  }
  const words = MEAT_WORDS[meat] ?? [meat.toLowerCase()];
  return words.some((word) => hasWord(blob, word));
}

export function filterCatalog(hits: MealSearchHit[], filters: MealFilters) {
  const q = filters.query.trim().toLowerCase();
  return hits.filter((hit) => {
    if (q && !hit.title.toLowerCase().includes(q)) {
      return false;
    }
    if (filters.category && filters.category !== 'Any' && hit.category !== filters.category) {
      return false;
    }
    if (filters.area && filters.area !== 'Any' && hit.area !== filters.area) {
      return false;
    }
    return matchesMeat(hit, filters.meat);
  });
}

export function catalogFacets(hits: MealSearchHit[]) {
  const categories = [...new Set(hits.map((hit) => hit.category).filter(Boolean))].sort();
  const areas = [...new Set(hits.map((hit) => hit.area).filter(Boolean))].sort();
  return { categories, areas };
}

async function loadCatalog(): Promise<MealSearchHit[]> {
  const byId = new Map<string, MealSearchHit>();
  const chunkSize = 8;
  for (let i = 0; i < LETTERS.length; i += chunkSize) {
    const chunk = LETTERS.slice(i, i + chunkSize);
    const pages = await Promise.all(chunk.map((letter) => mealDbJson(`search.php?f=${letter}`)));
    for (const data of pages) {
      for (const meal of data.meals ?? []) {
        const hit = hitFromMeal(meal);
        if (hit) {
          byId.set(hit.id, hit);
        }
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export async function fetchCatalog(): Promise<MealSearchHit[]> {
  if (!catalogPromise) {
    catalogPromise = loadCatalog().catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

export async function lookupMeal(id: string): Promise<RecipeDraft> {
  let meal = mealCache.get(id);
  if (!meal) {
    const data = await mealDbJson(`lookup.php?i=${encodeURIComponent(id)}`);
    meal = data.meals?.[0];
    if (meal?.idMeal) {
      mealCache.set(meal.idMeal, meal);
    }
  }
  if (!meal) {
    throw new Error('That recipe is no longer listed.');
  }
  const draft = mealToDraft(meal);
  if (!draft.title || draft.ingredients.length === 0) {
    throw new Error('That listing is missing ingredients.');
  }
  return draft;
}
