import { Pressable, StyleSheet, Text, View } from 'react-native';

import { planCook } from '@/lib/matchPantry';
import { formatMacros } from '@/lib/nutrition';
import type { PantryItem } from '@/store/pantrySlice';
import type { Recipe } from '@/store/recipesSlice';

type RecipeRowProps = {
  recipe: Recipe;
  pantryItems: PantryItem[];
  onPress: (recipe: Recipe) => void;
};

export function RecipeRow({ recipe, pantryItems, onPress }: RecipeRowProps) {
  const count = recipe.ingredients.length;
  const plan = planCook(recipe, pantryItems);
  const cookLabel = plan.ok
    ? 'Can cook'
    : plan.lines.some((line) => line.kind === 'ok')
      ? 'Partial'
      : 'Need items';
  const cookStyle = plan.ok ? styles.can : styles.need;

  return (
    <Pressable onPress={() => onPress(recipe)} style={styles.row}>
      <View style={styles.copy}>
        <Text style={styles.name}>{recipe.title}</Text>
        <Text style={styles.meta}>
          {recipe.servings} serving{recipe.servings === 1 ? '' : 's'} · {count}{' '}
          ingredient{count === 1 ? '' : 's'}
          {formatMacros(recipe) ? ` · ${recipe.calories ?? '—'} kcal` : ''}
        </Text>
      </View>
      <Text style={cookStyle}>{cookLabel}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    backgroundColor: '#f4f7f4',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  copy: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
  },
  meta: {
    color: '#4b5563',
    fontSize: 14,
    marginTop: 4,
  },
  can: {
    color: '#2f6b4f',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 8,
  },
  need: {
    color: '#b45309',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 8,
  },
  chevron: {
    color: '#6b7280',
    fontSize: 24,
    marginLeft: 8,
  },
});
