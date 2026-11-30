import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { Provider } from 'react-redux';

import { store } from '@/store';
import { useAppDispatch } from '@/store/hooks';
import { fetchPantry } from '@/store/pantrySlice';
import { fetchRecipes } from '@/store/recipesSlice';
import { fetchShopExtras } from '@/store/shopExtrasSlice';

function LoadData() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(fetchPantry());
    dispatch(fetchRecipes());
    dispatch(fetchShopExtras());
  }, [dispatch]);

  return null;
}

export default function Layout() {
  return (
    <Provider store={store}>
      <LoadData />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#2f6b4f' },
          headerTintColor: '#ffffff',
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="details" />
        <Stack.Screen name="recipe/[id]" />
        <Stack.Screen name="recipe/new" />
        <Stack.Screen name="recipe/edit" />
      </Stack>
    </Provider>
  );
}
