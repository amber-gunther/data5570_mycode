import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';

import { emptyMacros, type RecipeMacros } from '@/lib/nutrition';
import { supabase, throwIfError } from '@/lib/supabase';

export type RecipeIngredient = {
  id: number;
  name: string;
  quantity: string;
  unit: string;
};

export type Recipe = {
  id: number;
  title: string;
  notes: string;
  servings: number;
  ingredients: RecipeIngredient[];
} & RecipeMacros;

export type RecipeDraft = {
  title: string;
  notes: string;
  servings: number;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  ingredients: { name: string; quantity: string; unit: string }[];
};

export const demoRecipes: Recipe[] = [
  {
    id: 2,
    title: 'Scrambled eggs',
    notes: 'Beat eggs with a splash of milk and cook in a buttered pan.',
    servings: 1,
    ...emptyMacros(),
    ingredients: [
      { id: 1, name: 'Eggs', quantity: '2', unit: 'count' },
      { id: 2, name: 'Milk', quantity: '0.25', unit: 'cup' },
    ],
  },
  {
    id: 1,
    title: 'Peanut butter and jelly sandwich',
    notes: 'Spread peanut butter and jelly on bread, then close the sandwich.',
    servings: 1,
    ...emptyMacros(),
    ingredients: [
      { id: 3, name: 'Bread', quantity: '2', unit: 'slices' },
      { id: 4, name: 'Peanut butter', quantity: '2', unit: 'Tbsp' },
      { id: 5, name: 'Jelly/Jam', quantity: '1', unit: 'Tbsp' },
    ],
  },
];

function parseMacro(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function macrosFromDraft(draft: RecipeDraft): RecipeMacros {
  return {
    calories: parseMacro(draft.calories),
    proteinG: parseMacro(draft.proteinG),
    carbsG: parseMacro(draft.carbsG),
    fatG: parseMacro(draft.fatG),
  };
}

function macrosPayload(draft: RecipeDraft) {
  const macros = macrosFromDraft(draft);
  return {
    calories: macros.calories,
    protein_g: macros.proteinG,
    carbs_g: macros.carbsG,
    fat_g: macros.fatG,
  };
}

function parseRecipe(row: unknown): Recipe {
  const item = row as Record<string, unknown>;
  const rawIngredients = Array.isArray(item.ingredients) ? item.ingredients : [];
  return {
    id: Number(item.id),
    title: String(item.title ?? 'Untitled recipe'),
    notes: String(item.notes ?? ''),
    servings: Number(item.servings ?? 1),
    calories: parseMacro(item.calories),
    proteinG: parseMacro(item.protein_g ?? item.proteinG),
    carbsG: parseMacro(item.carbs_g ?? item.carbsG),
    fatG: parseMacro(item.fat_g ?? item.fatG),
    ingredients: rawIngredients.map((line, index) => {
      const ingredient = line as Record<string, unknown>;
      return {
        id: Number(ingredient.id ?? index + 1),
        name: String(ingredient.name ?? ''),
        quantity: String(ingredient.quantity ?? ''),
        unit: String(ingredient.unit ?? ''),
      };
    }),
  };
}

export function parseRecipes(payload: unknown): Recipe[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.map(parseRecipe);
}

type RecipesState = {
  items: Recipe[];
  status: 'idle' | 'ready';
  selectedIds: number[];
  shopServings: Record<number, number>;
  nextLocalId: number;
};

const initialState: RecipesState = {
  items: [],
  status: 'idle',
  selectedIds: [],
  shopServings: {},
  nextLocalId: 500,
};

const RECIPE_SELECT =
  'id, title, notes, servings, calories, protein_g, carbs_g, fat_g, ingredients:recipe_ingredients(id, name, quantity, unit)';
const RECIPE_SELECT_BASIC = 'id, title, notes, servings, ingredients:recipe_ingredients(id, name, quantity, unit)';

async function loadRecipe(id: number) {
  const full = await supabase.from('recipes').select(RECIPE_SELECT).eq('id', id).single();
  if (!full.error) {
    return parseRecipe(full.data);
  }
  const basic = await supabase.from('recipes').select(RECIPE_SELECT_BASIC).eq('id', id).single();
  throwIfError(basic.error);
  return parseRecipe(basic.data);
}

export const fetchRecipes = createAsyncThunk('recipes/fetch', async () => {
  const full = await supabase.from('recipes').select(RECIPE_SELECT);
  if (!full.error) {
    return parseRecipes(full.data ?? []);
  }
  const basic = await supabase.from('recipes').select(RECIPE_SELECT_BASIC);
  throwIfError(basic.error);
  return parseRecipes(basic.data ?? []);
});

export const createRecipe = createAsyncThunk('recipes/create', async (draft: RecipeDraft) => {
  const base = {
    title: draft.title,
    notes: draft.notes,
    servings: draft.servings,
  };
  let created = await supabase
    .from('recipes')
    .insert({ ...base, ...macrosPayload(draft) })
    .select('id')
    .single();
  if (created.error) {
    created = await supabase.from('recipes').insert(base).select('id').single();
  }
  throwIfError(created.error);
  if (!created.data) {
    throw new Error('Recipe was not created.');
  }
  const recipeId = created.data.id;
  const lines = draft.ingredients
    .filter((line) => line.name.trim())
    .map((line) => ({
      recipe_id: recipeId,
      name: line.name.trim(),
      quantity: line.quantity || '1',
      unit: line.unit || 'count',
    }));
  if (lines.length > 0) {
    const { error: lineError } = await supabase.from('recipe_ingredients').insert(lines);
    throwIfError(lineError);
  }
  return loadRecipe(recipeId);
});

export const updateRecipe = createAsyncThunk(
  'recipes/update',
  async ({ id, draft }: { id: number; draft: RecipeDraft }) => {
    const base = {
      title: draft.title,
      notes: draft.notes,
      servings: draft.servings,
    };
    let updateError = (
      await supabase.from('recipes').update({ ...base, ...macrosPayload(draft) }).eq('id', id)
    ).error;
    if (updateError) {
      updateError = (await supabase.from('recipes').update(base).eq('id', id)).error;
    }
    throwIfError(updateError);
    const { error: deleteError } = await supabase.from('recipe_ingredients').delete().eq('recipe_id', id);
    throwIfError(deleteError);
    const lines = draft.ingredients
      .filter((line) => line.name.trim())
      .map((line) => ({
        recipe_id: id,
        name: line.name.trim(),
        quantity: line.quantity || '1',
        unit: line.unit || 'count',
      }));
    if (lines.length > 0) {
      const { error: lineError } = await supabase.from('recipe_ingredients').insert(lines);
      throwIfError(lineError);
    }
    return loadRecipe(id);
  },
);

export const patchRecipeMacros = createAsyncThunk(
  'recipes/patchMacros',
  async ({ id, macros }: { id: number; macros: RecipeMacros }) => {
    const payload = {
      calories: macros.calories,
      protein_g: macros.proteinG,
      carbs_g: macros.carbsG,
      fat_g: macros.fatG,
    };
    const { error } = await supabase.from('recipes').update(payload).eq('id', id);
    throwIfError(error);
    return { id, macros };
  },
);

export const deleteRecipe = createAsyncThunk('recipes/delete', async (id: number) => {
  const { error } = await supabase.from('recipes').delete().eq('id', id);
  throwIfError(error);
  return id;
});

const recipesSlice = createSlice({
  name: 'recipes',
  initialState,
  reducers: {
    setRecipes(state, action: PayloadAction<Recipe[]>) {
      state.items = action.payload;
      state.status = 'ready';
    },
    toggleSelected(state, action: PayloadAction<number>) {
      if (state.selectedIds.includes(action.payload)) {
        state.selectedIds = state.selectedIds.filter((id) => id !== action.payload);
        delete state.shopServings[action.payload];
      } else {
        state.selectedIds.push(action.payload);
      }
    },
    selectRecipe(state, action: PayloadAction<{ id: number; servings: number }>) {
      if (!state.selectedIds.includes(action.payload.id)) {
        state.selectedIds.push(action.payload.id);
      }
      state.shopServings[action.payload.id] = Math.max(1, action.payload.servings);
    },
    addRecipeLocal(state, action: PayloadAction<RecipeDraft>) {
      state.items.unshift({
        id: state.nextLocalId,
        title: action.payload.title,
        notes: action.payload.notes,
        servings: action.payload.servings,
        ...macrosFromDraft(action.payload),
        ingredients: action.payload.ingredients.map((line, index) => ({
          id: state.nextLocalId * 10 + index,
          ...line,
        })),
      });
      state.nextLocalId += 1;
      state.status = 'ready';
    },
    replaceRecipeLocal(state, action: PayloadAction<{ id: number; draft: RecipeDraft }>) {
      const index = state.items.findIndex((row) => row.id === action.payload.id);
      if (index < 0) {
        return;
      }
      state.items[index] = {
        id: action.payload.id,
        title: action.payload.draft.title,
        notes: action.payload.draft.notes,
        servings: action.payload.draft.servings,
        ...macrosFromDraft(action.payload.draft),
        ingredients: action.payload.draft.ingredients.map((line, lineIndex) => ({
          id: action.payload.id * 10 + lineIndex,
          ...line,
        })),
      };
    },
    setRecipeMacrosLocal(state, action: PayloadAction<{ id: number; macros: RecipeMacros }>) {
      const index = state.items.findIndex((row) => row.id === action.payload.id);
      if (index < 0) {
        return;
      }
      state.items[index] = { ...state.items[index], ...action.payload.macros };
    },
    removeRecipeLocal(state, action: PayloadAction<number>) {
      state.items = state.items.filter((row) => row.id !== action.payload);
      state.selectedIds = state.selectedIds.filter((id) => id !== action.payload);
      delete state.shopServings[action.payload];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRecipes.fulfilled, (state, action) => {
        state.items = action.payload;
        state.status = 'ready';
      })
      .addCase(fetchRecipes.rejected, (state) => {
        if (state.status === 'idle') {
          state.items = demoRecipes;
          state.status = 'ready';
        }
      })
      .addCase(createRecipe.fulfilled, (state, action) => {
        state.items.unshift(action.payload);
        state.status = 'ready';
      })
      .addCase(updateRecipe.fulfilled, (state, action) => {
        const index = state.items.findIndex((row) => row.id === action.payload.id);
        if (index >= 0) {
          state.items[index] = action.payload;
        }
      })
      .addCase(patchRecipeMacros.fulfilled, (state, action) => {
        const index = state.items.findIndex((row) => row.id === action.payload.id);
        if (index >= 0) {
          state.items[index] = { ...state.items[index], ...action.payload.macros };
        }
      })
      .addCase(deleteRecipe.fulfilled, (state, action) => {
        state.items = state.items.filter((row) => row.id !== action.payload);
        state.selectedIds = state.selectedIds.filter((id) => id !== action.payload);
        delete state.shopServings[action.payload];
      });
  },
});

export const {
  setRecipes,
  toggleSelected,
  selectRecipe,
  addRecipeLocal,
  replaceRecipeLocal,
  setRecipeMacrosLocal,
  removeRecipeLocal,
} = recipesSlice.actions;
export default recipesSlice.reducer;
