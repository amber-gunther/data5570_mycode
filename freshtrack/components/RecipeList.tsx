import { StyleSheet, Text, View } from 'react-native';

import { RecipeRow } from '@/components/RecipeRow';
import type { PantryItem } from '@/store/pantrySlice';
import type { Recipe } from '@/store/recipesSlice';

type RecipeListProps = {
  recipes: Recipe[];
  pantryItems: PantryItem[];
  onSelect: (recipe: Recipe) => void;
};

export function RecipeList({ recipes, pantryItems, onSelect }: RecipeListProps) {
  if (recipes.length === 0) {
    return (
      <Text style={styles.empty}>No saved recipes yet. Tap Add a recipe to search online or type your own.</Text>
    );
  }

  return (
    <View style={styles.list}>
      {recipes.map((recipe) => (
        <RecipeRow
          key={recipe.id}
          recipe={recipe}
          pantryItems={pantryItems}
          onPress={onSelect}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    marginBottom: 16,
  },
  empty: {
    color: '#4b5563',
    textAlign: 'center',
  },
});
