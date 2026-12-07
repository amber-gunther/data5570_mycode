import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';

import { isKind, type StorageKind, type StoragePlace } from '@/lib/storagePlaces';
import { supabase, throwIfError } from '@/lib/supabase';

export type UnpackLine = {
  name: string;
  quantity: string;
  unit: string;
  place: string;
  extraIds: number[];
};

function parsePlace(row: unknown): StoragePlace {
  const item = row as Record<string, unknown>;
  const kind = String(item.kind ?? 'pantry');
  return {
    id: Number(item.id),
    name: String(item.name ?? 'storage'),
    kind: isKind(kind) ? kind : 'pantry',
  };
}

type State = {
  items: StoragePlace[];
  unpack: UnpackLine[];
  nextLocalId: number;
};

const initialState: State = {
  items: [],
  unpack: [],
  nextLocalId: 700,
};

export const fetchStoragePlaces = createAsyncThunk('storagePlaces/fetch', async () => {
  const { data, error } = await supabase.from('storage_places').select('*').order('id');
  throwIfError(error);
  return (data ?? []).map(parsePlace);
});

export const createStoragePlace = createAsyncThunk(
  'storagePlaces/create',
  async (draft: { name: string; kind: StorageKind }) => {
    const { data, error } = await supabase
      .from('storage_places')
      .insert({ name: draft.name, kind: draft.kind })
      .select()
      .single();
    throwIfError(error);
    return parsePlace(data);
  },
);

export const deleteStoragePlace = createAsyncThunk('storagePlaces/delete', async (id: number) => {
  const { error } = await supabase.from('storage_places').delete().eq('id', id);
  throwIfError(error);
  return id;
});

const storagePlacesSlice = createSlice({
  name: 'storagePlaces',
  initialState,
  reducers: {
    addPlaceLocal(state, action: PayloadAction<{ name: string; kind: StorageKind }>) {
      state.items.push({
        id: state.nextLocalId,
        name: action.payload.name,
        kind: action.payload.kind,
      });
      state.nextLocalId += 1;
    },
    removePlaceLocal(state, action: PayloadAction<number>) {
      state.items = state.items.filter((row) => row.id !== action.payload);
    },
    setUnpack(state, action: PayloadAction<UnpackLine[]>) {
      state.unpack = action.payload;
    },
    setUnpackPlace(state, action: PayloadAction<{ index: number; place: string }>) {
      if (state.unpack[action.payload.index]) {
        state.unpack[action.payload.index].place = action.payload.place;
      }
    },
    removeUnpackLine(state, action: PayloadAction<number>) {
      state.unpack = state.unpack.filter((_, index) => index !== action.payload);
    },
    clearUnpack(state) {
      state.unpack = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchStoragePlaces.fulfilled, (state, action) => {
        state.items = action.payload;
      })
      .addCase(fetchStoragePlaces.rejected, (state) => {
        state.items = state.items;
      })
      .addCase(createStoragePlace.fulfilled, (state, action) => {
        state.items.push(action.payload);
      })
      .addCase(deleteStoragePlace.fulfilled, (state, action) => {
        state.items = state.items.filter((row) => row.id !== action.payload);
      });
  },
});

export const {
  addPlaceLocal,
  removePlaceLocal,
  setUnpack,
  setUnpackPlace,
  removeUnpackLine,
  clearUnpack,
} = storagePlacesSlice.actions;
export default storagePlacesSlice.reducer;
