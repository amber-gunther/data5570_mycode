import type { RecipeDraft } from '@/store/recipesSlice';

const MEALDB = 'https://www.themealdb.com/api/json/v1/1';

export type MealSearchHit = {
  id: string;
  title: string;
  category: string;
  area: string;
  ingredients: string;
  source: string;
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

type MealDbMeal = {
  idMeal?: string;
  strMeal?: string;
  strCategory?: string;
  strArea?: string;
  strCountry?: string;
  strInstructions?: string;
  strSource?: string;
  strYoutube?: string;
  [key: string]: string | undefined;
};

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
  teasp: 'tsp',
  tablespoon: 'Tbsp',
  tablespoons: 'Tbsp',
  tbsp: 'Tbsp',
  tbsps: 'Tbsp',
  tbs: 'Tbsp',
  tblsp: 'Tbsp',
  cup: 'cup',
  cups: 'cup',
  ounce: 'oz',
  ounces: 'oz',
  oz: 'oz',
  floz: 'oz',
  pound: 'lb',
  pounds: 'lb',
  lb: 'lb',
  lbs: 'lb',
  gram: 'g',
  grams: 'g',
  g: 'g',
  kilogram: 'g',
  kilograms: 'g',
  kg: 'g',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  ml: 'ml',
  liter: 'ml',
  liters: 'ml',
  litre: 'ml',
  litres: 'ml',
  l: 'ml',
  pint: 'pint',
  pints: 'pint',
  gallon: 'gallon',
  gallons: 'gallon',
  slice: 'slices',
  slices: 'slices',
  clove: 'clove',
  cloves: 'clove',
  pinch: 'pinch',
  pinches: 'pinch',
  dash: 'pinch',
  can: 'can',
  cans: 'can',
  tin: 'can',
  tins: 'can',
  each: 'each',
  count: 'count',
  piece: 'each',
  pieces: 'each',
  whole: 'each',
};

export function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '1';
  }
  const fractions: [number, number][] = [
    [1, 8],
    [1, 4],
    [1, 3],
    [3, 8],
    [1, 2],
    [5, 8],
    [2, 3],
    [3, 4],
    [7, 8],
  ];
  const whole = Math.floor(value + 1e-9);
  const frac = value - whole;
  if (frac < 0.03) {
    return String(whole || Math.round(value * 100) / 100);
  }
  for (const [num, den] of fractions) {
    if (Math.abs(frac - num / den) < 0.04) {
      return whole > 0 ? `${whole} ${num}/${den}` : `${num}/${den}`;
    }
  }
  return String(Math.round(value * 100) / 100);
}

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

export function parseMeasure(measure: string): { quantity: string; unit: string; extra: string } {
  const cleaned = measure
    .replace(/[()]/g, ' ')
    .replace(/,/g, ' ')
    .replace(/(\d)\s*-\s*\d+(?:\s*\/\s*\d+)?/, '$1')
    .trim();
  if (!cleaned) {
    return { quantity: '1', unit: 'each', extra: '' };
  }
  if (/to taste|as needed|as desired|optional/i.test(cleaned) && !/\d/.test(cleaned)) {
    return { quantity: '', unit: 'to taste', extra: '' };
  }
  const split = cleaned.match(
    /^((?:\d+\s+)?(?:\d+\/\d+|[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\.?\d*))[-\s]*([a-zA-Z].*)?$/u,
  );
  const qtyText = split?.[1] ?? '';
  const restText = (split?.[2] ?? (qtyText ? '' : cleaned)).trim();
  let amount = fractionValue(qtyText.replace(/\s+/g, ' '));
  const restTokens = restText.split(/\s+/).filter(Boolean);
  const unitToken = (restTokens[0] ?? '').toLowerCase().replace(/[^a-z]/g, '');
  let mapped = UNIT_ALIASES[unitToken];
  if (unitToken === 'kg' || unitToken === 'kilogram' || unitToken === 'kilograms') {
    if (amount !== null) {
      amount *= 1000;
    }
    mapped = 'g';
  }
  if (unitToken === 'l' || unitToken === 'liter' || unitToken === 'litre' || unitToken === 'liters' || unitToken === 'litres') {
    if (amount !== null) {
      amount *= 1000;
    }
    mapped = 'ml';
  }
  const extra = (mapped ? restTokens.slice(1) : restTokens).join(' ').trim();
  const unit = mapped ?? (unitToken || 'each');
  const quantity = amount !== null ? formatAmount(amount) : qtyText || '1';
  return { quantity, unit, extra };
}

function ingredientsFromMeal(meal: MealDbMeal) {
  const lines: { name: string; quantity: string; unit: string }[] = [];
  for (let i = 1; i <= 20; i += 1) {
    const base = (meal[`strIngredient${i}`] ?? '').trim();
    if (!base) {
      continue;
    }
    const { quantity, unit, extra } = parseMeasure(meal[`strMeasure${i}`] ?? '');
    lines.push({
      name: extra ? `${base}, ${extra}` : base,
      quantity,
      unit,
    });
  }
  return lines;
}

function notesFromMeal(meal: MealDbMeal) {
  const steps = (meal.strInstructions ?? '').replace(/\r\n/g, '\n').trim();
  if (steps) {
    return steps;
  }
  const links = [meal.strSource, meal.strYoutube].filter((value) => (value ?? '').trim());
  if (links.length > 0) {
    return `No written steps in this listing. Source:\n${links.join('\n')}`;
  }
  return 'No written steps in this listing.';
}

function mealToDraft(meal: MealDbMeal): RecipeDraft {
  return {
    title: (meal.strMeal ?? '').trim(),
    notes: notesFromMeal(meal),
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
    id: `mealdb:${id}`,
    title,
    category: (meal.strCategory ?? '').trim(),
    area: (meal.strArea || meal.strCountry || '').trim(),
    ingredients: ingredientBlob(meal),
    source: 'TheMealDB',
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

export async function searchMeals(query: string): Promise<MealSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }
  const path =
    q.length === 1
      ? `search.php?f=${encodeURIComponent(q)}`
      : `search.php?s=${encodeURIComponent(q)}`;
  const data = await mealDbJson(path);
  return (data.meals ?? [])
    .map((meal) => hitFromMeal(meal))
    .filter((hit): hit is MealSearchHit => Boolean(hit));
}

export async function lookupMeal(id: string): Promise<RecipeDraft> {
  const rawId = id.startsWith('mealdb:') ? id.slice('mealdb:'.length) : id;
  const data = await mealDbJson(`lookup.php?i=${encodeURIComponent(rawId)}`);
  const meal = data.meals?.[0];
  if (meal?.idMeal) {
    mealCache.set(meal.idMeal, meal);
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
