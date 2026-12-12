import { formatAmount, parseMeasure, type MealSearchHit } from '@/lib/mealdb';
import type { RecipeDraft } from '@/store/recipesSlice';

const SPOON = 'https://api.spoonacular.com';
const KEY = process.env.EXPO_PUBLIC_SPOONACULAR_API_KEY ?? '';

type SpoonIngredient = {
  name?: string;
  amount?: number;
  unit?: string;
};

type SpoonRecipe = {
  id?: number;
  title?: string;
  servings?: number;
  dishTypes?: string[];
  cuisines?: string[];
  sourceUrl?: string;
  spoonacularSourceUrl?: string;
  extendedIngredients?: SpoonIngredient[];
  instructions?: string;
  analyzedInstructions?: { steps?: { step?: string }[] }[];
};

const recipeCache = new Map<string, SpoonRecipe>();

export function hasSpoonacularKey() {
  return KEY.trim().length > 0;
}

function hitFromRecipe(recipe: SpoonRecipe): MealSearchHit | null {
  const id = recipe.id != null ? String(recipe.id) : '';
  const title = (recipe.title ?? '').trim();
  if (!id || !title) {
    return null;
  }
  recipeCache.set(id, recipe);
  const ingredients = (recipe.extendedIngredients ?? [])
    .map((line) => (line.name ?? '').trim().toLowerCase())
    .filter(Boolean)
    .join(' | ');
  return {
    id: `spoon:${id}`,
    title,
    category: (recipe.dishTypes?.[0] ?? '').trim(),
    area: (recipe.cuisines?.[0] ?? '').trim(),
    ingredients,
    source: 'Spoonacular',
  };
}

function stepsFrom(recipe: SpoonRecipe) {
  const analyzed = (recipe.analyzedInstructions ?? [])
    .flatMap((block) => block.steps ?? [])
    .map((step) => (step.step ?? '').trim())
    .filter(Boolean);
  if (analyzed.length > 0) {
    return analyzed.map((step, index) => `${index + 1}. ${step}`).join('\n');
  }
  const html = (recipe.instructions ?? '').replace(/<[^>]+>/g, '\n').replace(/\s+\n/g, '\n').trim();
  if (html) {
    return html;
  }
  const source = (recipe.sourceUrl || recipe.spoonacularSourceUrl || '').trim();
  if (source) {
    return `No written steps in this listing. Source:\n${source}`;
  }
  return 'No written steps in this listing.';
}

function ingredientsFrom(recipe: SpoonRecipe) {
  return (recipe.extendedIngredients ?? [])
    .map((line) => {
      const base = (line.name ?? '').trim();
      if (!base) {
        return null;
      }
      const amount =
        typeof line.amount === 'number' && Number.isFinite(line.amount)
          ? formatAmount(line.amount)
          : '';
      const parsed = parseMeasure(`${amount} ${line.unit ?? ''}`.trim());
      return {
        name: parsed.extra ? `${base}, ${parsed.extra}` : base,
        quantity: parsed.quantity,
        unit: parsed.unit,
      };
    })
    .filter((line): line is { name: string; quantity: string; unit: string } => Boolean(line));
}

async function spoonJson(path: string) {
  const url = new URL(`${SPOON}${path}`);
  url.searchParams.set('apiKey', KEY);
  const response = await fetch(url.toString());
  if (response.status === 402 || response.status === 401) {
    throw new Error('Spoonacular quota or key failed.');
  }
  if (!response.ok) {
    throw new Error('Recipe search is unavailable right now.');
  }
  return response.json();
}

export async function searchSpoonacular(query: string): Promise<MealSearchHit[]> {
  if (!hasSpoonacularKey() || query.trim().length < 2) {
    return [];
  }
  const path = `/recipes/complexSearch?query=${encodeURIComponent(query.trim())}&number=20&addRecipeInformation=true&fillIngredients=true`;
  const body = (await spoonJson(path)) as { results?: SpoonRecipe[] };
  return (body.results ?? [])
    .map((recipe) => hitFromRecipe(recipe))
    .filter((hit): hit is MealSearchHit => Boolean(hit));
}

export async function lookupSpoonacular(id: string): Promise<RecipeDraft> {
  const rawId = id.startsWith('spoon:') ? id.slice('spoon:'.length) : id;
  const recipe = (await spoonJson(
    `/recipes/${encodeURIComponent(rawId)}/information`,
  )) as SpoonRecipe;
  if (recipe?.id != null) {
    recipeCache.set(String(recipe.id), recipe);
  }
  const title = (recipe.title ?? '').trim();
  const ingredients = ingredientsFrom(recipe);
  if (!title || ingredients.length === 0) {
    throw new Error('That listing is missing ingredients.');
  }
  const servings = recipe.servings && recipe.servings > 0 ? Math.round(recipe.servings) : 4;
  return {
    title,
    notes: stepsFrom(recipe),
    servings,
    calories: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    ingredients,
  };
}
