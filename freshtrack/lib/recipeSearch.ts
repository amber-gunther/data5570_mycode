import { lookupMeal, searchMeals, type MealSearchHit } from '@/lib/mealdb';
import { hasSpoonacularKey, lookupSpoonacular, searchSpoonacular } from '@/lib/spoonacular';
import type { RecipeDraft } from '@/store/recipesSlice';

export { hasSpoonacularKey };

function dedupe(hits: MealSearchHit[]) {
  const seen = new Set<string>();
  const out: MealSearchHit[] = [];
  for (const hit of hits) {
    const key = hit.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(hit);
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

export async function searchRecipes(query: string): Promise<MealSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }
  const [meals, spoons] = await Promise.all([
    searchMeals(q).catch(() => [] as MealSearchHit[]),
    searchSpoonacular(q).catch(() => [] as MealSearchHit[]),
  ]);
  return dedupe([...meals, ...spoons]);
}

export async function lookupOnlineRecipe(id: string): Promise<RecipeDraft> {
  if (id.startsWith('spoon:')) {
    return lookupSpoonacular(id);
  }
  return lookupMeal(id);
}
