import { convertQuantity } from '@/lib/units';

export type RecipeMacros = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

const USDA_KEY = process.env.EXPO_PUBLIC_USDA_API_KEY ?? 'DEMO_KEY';
const USDA_SEARCH = 'https://api.nal.usda.gov/fdc/v1/foods/search';

const COUNT_GRAMS: Record<string, number> = {
  egg: 50,
  eggs: 50,
  bread: 28,
  slice: 28,
  bagel: 95,
};

type UsdaNutrient = {
  nutrientNumber?: string;
  unitName?: string;
  value?: number;
};

type UsdaFood = {
  description?: string;
  foodNutrients?: UsdaNutrient[];
};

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
    return asMl;
  }
  const key = name.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  for (const [token, grams] of Object.entries(COUNT_GRAMS)) {
    if (key.includes(token)) {
      return qty * grams;
    }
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
      return d.includes('whole') || d.includes('raw') || d.startsWith(q);
    }) ??
    ranked[0] ??
    foods[0]
  );
}

async function searchUsda(name: string): Promise<UsdaFood | null> {
  const query = name.trim() || 'food';
  const url = new URL(USDA_SEARCH);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', '5');
  url.searchParams.set('api_key', USDA_KEY);
  url.searchParams.append('dataType', 'SR Legacy');
  url.searchParams.append('dataType', 'Foundation');
  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`USDA search failed (${res.status})`);
  }
  const body = (await res.json()) as { foods?: UsdaFood[] };
  const foods = body.foods ?? [];
  if (foods.length === 0) {
    return null;
  }
  return pickFood(query, foods);
}

export async function ensureRecipeMacros<
  T extends {
    servings: number;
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
  const macros = await estimateRecipeMacros(draft);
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
  ingredients: { name: string; quantity: string; unit: string }[];
}): Promise<RecipeMacros> {
  const servings = input.servings > 0 ? input.servings : 1;
  let calories = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let matched = 0;

  for (const line of input.ingredients) {
    if (!line.name.trim()) {
      continue;
    }
    const grams = gramsForLine(line.name, line.quantity, line.unit);
    if (grams <= 0) {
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

  return roundMacros({
    calories: calories / servings,
    proteinG: proteinG / servings,
    carbsG: carbsG / servings,
    fatG: fatG / servings,
  });
}
