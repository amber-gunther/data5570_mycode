import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Container } from '@/components/Container';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  adjustQuantity,
  deletePantryItem,
  isOnHand,
  markThrownOut,
  patchPantryQuantity,
  patchPantryStatus,
  removeItem,
  replaceItem,
  updatePantryItem,
} from '@/store/pantrySlice';

export default function Details() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const itemId = Number(id);
  const item = useAppSelector((state) =>
    state.pantry.items.find((row) => row.id === itemId),
  );
  const quantity = item ? Number(item.quantity) : 0;
  const canDecrease = Number.isFinite(quantity) && quantity > 0;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState('');
  const [storage, setStorage] = useState('');
  const [boughtOn, setBoughtOn] = useState('');
  const [expiry, setExpiry] = useState('');

  function startEdit() {
    if (!item) {
      return;
    }
    setName(item.name);
    setQty(item.quantity);
    setUnit(item.unit);
    setStorage(item.storage_zone);
    setBoughtOn(item.bought_on ?? '');
    setExpiry(item.expiry_date ?? '');
    setEditing(true);
  }

  function handleSave() {
    if (!item) {
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const payload = {
      id: item.id,
      name: trimmed,
      quantity: qty.trim() || '0',
      unit: unit.trim() || 'count',
      storage_zone: storage.trim() || 'pantry',
      expiry_date: expiry.trim() || null,
      bought_on: boughtOn.trim() || null,
    };
    dispatch(updatePantryItem(payload))
      .unwrap()
      .then((saved) => {
        setEditing(false);
        if (!isOnHand(saved)) {
          router.back();
        }
      })
      .catch(() => {
        dispatch(
          replaceItem({
            ...item,
            ...payload,
            status: item.status,
          }),
        );
        setEditing(false);
        if (Number(payload.quantity) <= 0) {
          router.back();
        }
      });
  }

  function nextQuantity(delta: number) {
    if (!item) {
      return null;
    }
    const current = Number(item.quantity);
    if (!Number.isFinite(current)) {
      return null;
    }
    return String(Math.max(0, Math.round((current + delta) * 100) / 100));
  }

  function handleStep(delta: number) {
    if (!item) {
      return;
    }
    const quantityValue = nextQuantity(delta);
    if (quantityValue === null) {
      return;
    }
    dispatch(patchPantryQuantity({ id: item.id, quantity: quantityValue }))
      .unwrap()
      .then(() => {
        if (Number(quantityValue) <= 0) {
          router.back();
        }
      })
      .catch(() => {
        dispatch(adjustQuantity({ id: item.id, delta }));
        if (Number(quantityValue) <= 0) {
          router.back();
        }
      });
  }

  function handleThrowOut() {
    if (!item) {
      return;
    }
    dispatch(patchPantryStatus({ id: item.id, status: 'thrown_out' }))
      .unwrap()
      .then(() => router.back())
      .catch(() => {
        dispatch(markThrownOut(item.id));
        router.back();
      });
  }

  function handleRemove() {
    if (!item) {
      return;
    }
    dispatch(deletePantryItem(item.id))
      .unwrap()
      .then(() => router.back())
      .catch(() => {
        dispatch(removeItem(item.id));
        router.back();
      });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: item?.name ?? 'Item details' }} />
      <Container>
        {item ? (
          editing ? (
            <>
              <Text style={styles.label}>Name</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} />
              <Text style={styles.label}>Quantity</Text>
              <View style={styles.fieldRow}>
                <TextInput
                  style={[styles.input, styles.half]}
                  value={qty}
                  onChangeText={setQty}
                  keyboardType="numeric"
                />
                <TextInput
                  style={[styles.input, styles.half]}
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="Unit"
                />
              </View>
              <Text style={styles.label}>Storage</Text>
              <TextInput
                style={styles.input}
                value={storage}
                onChangeText={setStorage}
                placeholder="fridge / pantry / freezer"
              />
              <Text style={styles.label}>Bought on</Text>
              <TextInput
                style={styles.input}
                value={boughtOn}
                onChangeText={setBoughtOn}
                placeholder="YYYY-MM-DD"
              />
              <Text style={styles.label}>Expiry</Text>
              <TextInput
                style={styles.input}
                value={expiry}
                onChangeText={setExpiry}
                placeholder="YYYY-MM-DD (optional)"
              />
              <Button title="Save changes" onPress={handleSave} />
              <Button title="Cancel" onPress={() => setEditing(false)} style={styles.secondary} />
            </>
          ) : (
            <>
              <Text style={styles.label}>Quantity</Text>
              <View style={styles.qtyRow}>
                <Button
                  title="−"
                  disabled={!canDecrease}
                  onPress={() => handleStep(-1)}
                  style={styles.step}
                />
                <Text style={styles.value}>
                  {item.quantity} {item.unit}
                </Text>
                <Button title="+" onPress={() => handleStep(1)} style={styles.step} />
              </View>
              <Text style={styles.hint}>
                Use − / + for spills, snacks, or anything that isn't a saved recipe. Quantity
                cannot go below 0.
              </Text>
              <Text style={styles.label}>Storage</Text>
              <Text style={styles.value}>{item.storage_zone}</Text>
              <Text style={styles.label}>Status</Text>
              <Text style={styles.value}>{item.status}</Text>
              <Text style={styles.label}>Bought on</Text>
              <Text style={styles.value}>{item.bought_on ?? 'Not set'}</Text>
              <Text style={styles.label}>Expiry</Text>
              <Text style={styles.value}>{item.expiry_date ?? 'Not set'}</Text>
              <Button title="Edit lot" onPress={startEdit} />
              <Button title="Throw out" onPress={handleThrowOut} />
              <Button title="Remove from pantry" onPress={handleRemove} />
            </>
          )
        ) : (
          <Text style={styles.missing}>That pantry item is not in the store.</Text>
        )}
      </Container>
    </ScrollView>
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
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
    textAlign: 'center',
  },
  hint: {
    color: '#6b7280',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
    marginTop: 4,
  },
  missing: {
    fontSize: 16,
    textAlign: 'center',
  },
  input: {
    borderColor: '#d1d5db',
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  secondary: {
    backgroundColor: '#9ca3af',
  },
});
