import { configureStore } from '@reduxjs/toolkit';

import pantryReducer from './pantrySlice';
import recipesReducer from './recipesSlice';
import shopExtrasReducer from './shopExtrasSlice';
import storagePlacesReducer from './storagePlacesSlice';

export const store = configureStore({
  reducer: {
    pantry: pantryReducer,
    recipes: recipesReducer,
    shopExtras: shopExtrasReducer,
    storagePlaces: storagePlacesReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
