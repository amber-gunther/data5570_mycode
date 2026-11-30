import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';

import { supabase, throwIfError } from '@/lib/supabase';

export type ShopExtra = {
  id: number;
  name: string;
  quantity: string;
  unit: string;
  keepOnHand: boolean;
};

export type ShopExtraDraft = {
  name: string;
  quantity: string;
  unit: string;
  keepOnHand: boolean;
};

function parseShopExtra(row: unknown): ShopExtra {
  const item = row as Record<string, unknown>;
  return {
    id: Number(item.id),
    name: String(item.name ?? 'Unnamed'),
    quantity: String(item.quantity ?? ''),
    unit: String(item.unit ?? 'count'),
    keepOnHand: Boolean(item.keep_on_hand ?? item.keepOnHand),
  };
}

function parseShopExtras(payload: unknown): ShopExtra[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.map(parseShopExtra);
}

type ShopExtrasState = {
  items: ShopExtra[];
  status: 'idle' | 'ready';
  nextLocalId: number;
};

const initialState: ShopExtrasState = {
  items: [],
  status: 'idle',
  nextLocalId: 900,
};

export const fetchShopExtras = createAsyncThunk('shopExtras/fetch', async () => {
  const { data, error } = await supabase.from('shop_extras').select('*').order('id');
  throwIfError(error);
  return parseShopExtras(data ?? []);
});

export const createShopExtra = createAsyncThunk('shopExtras/create', async (draft: ShopExtraDraft) => {
  const { data, error } = await supabase
    .from('shop_extras')
    .insert({
      name: draft.name,
      quantity: draft.quantity,
      unit: draft.unit,
      keep_on_hand: draft.keepOnHand,
    })
    .select()
    .single();
  throwIfError(error);
  return parseShopExtra(data);
});

export const deleteShopExtra = createAsyncThunk('shopExtras/delete', async (id: number) => {
  const { error } = await supabase.from('shop_extras').delete().eq('id', id);
  throwIfError(error);
  return id;
});

const shopExtrasSlice = createSlice({
  name: 'shopExtras',
  initialState,
  reducers: {
    addExtraLocal(state, action: PayloadAction<ShopExtraDraft>) {
      state.items.push({
        id: state.nextLocalId,
        name: action.payload.name,
        quantity: action.payload.quantity,
        unit: action.payload.unit,
        keepOnHand: action.payload.keepOnHand,
      });
      state.nextLocalId += 1;
      state.status = 'ready';
    },
    removeExtraLocal(state, action: PayloadAction<number>) {
      state.items = state.items.filter((row) => row.id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchShopExtras.fulfilled, (state, action) => {
        state.items = action.payload;
        state.status = 'ready';
      })
      .addCase(fetchShopExtras.rejected, (state) => {
        if (state.status === 'idle') {
          state.items = [];
          state.status = 'ready';
        }
      })
      .addCase(createShopExtra.fulfilled, (state, action) => {
        state.items.push(action.payload);
        state.status = 'ready';
      })
      .addCase(deleteShopExtra.fulfilled, (state, action) => {
        state.items = state.items.filter((row) => row.id !== action.payload);
      });
  },
});

export const { addExtraLocal, removeExtraLocal } = shopExtrasSlice.actions;
export default shopExtrasSlice.reducer;
