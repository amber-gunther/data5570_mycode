import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Container } from '@/components/Container';
import { planCook, scaleRecipe } from '@/lib/matchPantry';
import { estimateRecipeMacros, formatMacros, macrosAreBlank } from '@/lib/nutrition';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  cookRecipeOnServer,
  isOnHand,
  restoreLots,
  undoLastCookOnServer,
  useIngredients,
} from '@/store/pantrySlice';
import { supabase } from '@/lib/supabase';
import {
  deleteRecipe,
  patchRecipeMacros,
  removeRecipeLocal,
  selectRecipe,
  setRecipeMacrosLocal,
} from '@/store/recipesSlice';

export async function generateStaticParams(): Promise<{ id: string }[]> {
  const { data } = await supabase.from('recipes').select('id');
  return (data ?? []).map((row) => ({ id: String(row.id) }));
}

export default function RecipeDetails() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const dispatch = useAppDispatch();
  const router = useRouter();
  const recipeId = Number(id);
  const pantryItems = useAppSelector((state) => state.pantry.items.filter(isOnHand));
  const lastCook = useAppSelector((state) => state.pantry.lastCook);
  const recipe = useAppSelector((state) =>
    state.recipes.items.find((row) => row.id === recipeId),
  );
  const onShopList = useAppSelector((state) => state.recipes.selectedIds.includes(recipeId));
  const [cookServings, setCookServings] = useState(1);
  const [message, setMessage] = useState('');
  const scaled = recipe ? scaleRecipe(recipe, cookServings) : null;
  const plan = scaled ? planCook(scaled, pantryItems) : null;

  useEffect(() => {
    if (recipe) {
      setCookServings(recipe.servings);
    }
  }, [recipe?.id, recipe?.servings]);

  useEffect(() => {
    if (!recipe || !macrosAreBlank(recipe)) {
      return;
    }
    let cancelled = false;
    estimateRecipeMacros(recipe)
      .then((macros) => {
        if (cancelled || macrosAreBlank(macros)) {
          return;
        }
        dispatch(patchRecipeMacros({ id: recipe.id, macros }))
          .unwrap()
          .catch(() => {
            dispatch(setRecipeMacrosLocal({ id: recipe.id, macros }));
          });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [dispatch, recipe?.id]);

  function handleMadeThis() {
    if (!plan?.ok) {
      return;
    }
    dispatch(cookRecipeOnServer(plan.deductions))
      .unwrap()
      .then(() => setMessage('Used those ingredients from the pantry. You can undo.'))
      .catch(() => {
        dispatch(useIngredients(plan.deductions));
        setMessage('Used those ingredients on this device.');
      });
  }

  function handleUndo() {
    if (!lastCook) {
      return;
    }
    dispatch(undoLastCookOnServer())
      .unwrap()
      .then(() => setMessage('Cook undone.'))
      .catch(() => {
        dispatch(restoreLots(lastCook));
        setMessage('Cook undone on this device.');
      });
  }

  function handleDelete() {
    if (!recipe) {
      return;
    }
    dispatch(deleteRecipe(recipe.id))
      .unwrap()
      .then(() => router.back())
      .catch(() => {
        dispatch(removeRecipeLocal(recipe.id));
        router.back();
      });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: recipe?.title ?? 'Recipe' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Container>
          {recipe ? (
            <>
              <Text style={styles.label}>Servings</Text>
              <View style={styles.qtyRow}>
                <Button
                  title="−"
                  disabled={cookServings <= 1}
                  onPress={() => setCookServings((value) => Math.max(1, value - 1))}
                  style={styles.step}
                />
                <Text style={styles.value}>
                  {cookServings}
                  {recipe.servings !== cookServings ? ` (written for ${recipe.servings})` : ''}
                </Text>
                <Button
                  title="+"
                  onPress={() => setCookServings((value) => value + 1)}
                  style={styles.step}
                />
              </View>
              {formatMacros(scaled ?? recipe) ? (
                <>
                  <Text style={styles.label}>Macros</Text>
                  <Text style={styles.notes}>
                    {formatMacros(scaled ?? recipe)}
                    {cookServings !== recipe.servings ? ' for these servings' : ' per serving'}
                  </Text>
                </>
              ) : null}
              {recipe.notes ? (
                <>
                  <Text style={styles.label}>Notes and steps</Text>
                  <Text style={styles.notes}>{recipe.notes}</Text>
                </>
              ) : null}
              <Text style={styles.label}>Ingredients vs pantry</Text>
              {(scaled ?? recipe).ingredients.map((line) => {
                const check = plan?.lines.find((row) => row.ingredientId === line.id);
                const kind = check?.kind ?? 'missing';
                const badge =
                  kind === 'ok' ? 'Have' : kind === 'unit' ? 'Unit' : kind === 'short' ? 'Short' : 'Need';
                const badgeStyle =
                  kind === 'ok'
                    ? styles.have
                    : kind === 'unit' || kind === 'short'
                      ? styles.warn
                      : styles.need;
                return (
                  <View key={line.id} style={styles.ingredient}>
                    <View style={styles.copy}>
                      <Text style={styles.ingredientName}>{line.name}</Text>
                      <Text style={styles.meta}>
                        {line.quantity} {line.unit}
                        {check && check.kind !== 'ok' ? ` · ${check.message}` : ''}
                      </Text>
                    </View>
                    <Text style={badgeStyle}>{badge}</Text>
                  </View>
                );
              })}
              <View style={styles.actions}>
                <Button
                  title={onShopList ? 'On shopping list' : 'Add to shopping list'}
                  onPress={() => {
                    dispatch(selectRecipe({ id: recipe.id, servings: cookServings }));
                    router.push('/shop');
                  }}
                />
                <Button
                  title="I made this"
                  disabled={!plan?.ok}
                  onPress={handleMadeThis}
                />
                {lastCook ? <Button title="Undo last cook" onPress={handleUndo} /> : null}
                <Button
                  title="Edit recipe"
                  onPress={() =>
                    router.push({ pathname: '/recipe/edit', params: { id: String(recipe.id) } })
                  }
                />
                <Button title="Delete recipe" onPress={handleDelete} />
              </View>
              {plan?.ok ? (
                <Text style={styles.blocked}>
                  If you have more than one lot of the same food, this uses the soonest expiry
                  first.
                </Text>
              ) : (
                <Text style={styles.blocked}>
                  I made this only works when every ingredient is in the pantry, uses a matching
                  unit, and you have enough. Missing items are not skipped.
                </Text>
              )}
              {message ? <Text style={styles.success}>{message}</Text> : null}
            </>
          ) : (
            <Text style={styles.missing}>That recipe is not in your list.</Text>
          )}
        </Container>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: 'white',
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  label: {
    color: '#6b7280',
    fontSize: 13,
    marginTop: 12,
    textTransform: 'uppercase',
  },
  qtyRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  step: {
    marginHorizontal: 0,
    minWidth: 56,
    padding: 12,
  },
  value: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
    minWidth: 48,
    paddingHorizontal: 12,
    textAlign: 'center',
  },
  notes: {
    fontSize: 16,
    lineHeight: 22,
    marginTop: 4,
  },
  ingredient: {
    alignItems: 'center',
    backgroundColor: '#f4f7f4',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  copy: {
    flex: 1,
  },
  ingredientName: {
    fontSize: 16,
    fontWeight: '600',
  },
  meta: {
    color: '#4b5563',
    fontSize: 14,
    marginTop: 2,
  },
  have: {
    color: '#2f6b4f',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  need: {
    color: '#b45309',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  warn: {
    color: '#b45309',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  actions: {
    marginTop: 20,
  },
  blocked: {
    color: '#6b7280',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  success: {
    color: '#2f6b4f',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 12,
  },
  missing: {
    fontSize: 16,
    textAlign: 'center',
  },
});
