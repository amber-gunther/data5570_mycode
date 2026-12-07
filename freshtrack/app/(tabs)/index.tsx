import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { ChipPicker } from '@/components/ChipPicker';
import { Container } from '@/components/Container';
import { DateField } from '@/components/DateField';
import { PantryList } from '@/components/PantryList';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { localDateISO, sortByExpiry, useSoonItems } from '@/lib/expiry';
import { guessExpiry, STORAGE_ZONES } from '@/lib/shelfLife';
import { UNIT_CHOICES } from '@/lib/units';
import { addItem, createPantryItem, isOnHand, PantryItem } from '@/store/pantrySlice';

export default function Home() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const items = useAppSelector((state) =>
    sortByExpiry(state.pantry.items.filter(isOnHand)),
  );
  const soon = useSoonItems(items);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('count');
  const [storage, setStorage] = useState('pantry');
  const [expiry, setExpiry] = useState('');
  const [boughtOn, setBoughtOn] = useState(localDateISO());
  const [expiryTouched, setExpiryTouched] = useState(false);
  const guess = guessExpiry(name, storage, boughtOn);

  function applyGuess(nextName: string, nextStorage: string, nextBought: string) {
    if (expiryTouched) {
      return;
    }
    const next = guessExpiry(nextName, nextStorage, nextBought);
    setExpiry(next?.date ?? '');
  }

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const guessed = guessExpiry(trimmed, storage, boughtOn);
    const payload = {
      name: trimmed,
      quantity: quantity.trim() || '1',
      unit: unit.trim() || 'count',
      storage_zone: storage,
      expiry_date: expiry.trim() || guessed?.date || null,
      bought_on: boughtOn.trim() || localDateISO(),
    };
    dispatch(createPantryItem(payload)).unwrap().catch(() => {
      dispatch(addItem(payload));
    });
    setName('');
    setQuantity('');
    setUnit('count');
    setStorage('pantry');
    setExpiry('');
    setBoughtOn(localDateISO());
    setExpiryTouched(false);
  }

  function openDetails(item: PantryItem) {
    router.push({ pathname: '/details', params: { id: String(item.id) } });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Container>
        <Text style={styles.heading}>What's in the kitchen</Text>
        {soon.length > 0 ? (
          <Text style={styles.soonBanner}>
            Use soon ({soon.length}): {soon.map((item) => item.name).join(', ')}
          </Text>
        ) : null}
        <PantryList items={items} onSelect={openDetails} />

        <Text style={styles.subheading}>Add a lot</Text>
        <Text style={styles.hint}>
          Each add is its own package. Two milk jugs with different expiries stay as two rows;
          cooking uses the oldest first. Leave expiry blank and we guess from the food and storage.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Name (e.g. yogurt)"
          value={name}
          onChangeText={(value) => {
            setName(value);
            applyGuess(value, storage, boughtOn);
          }}
        />
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.half]}
            placeholder="Qty"
            keyboardType="numeric"
            value={quantity}
            onChangeText={setQuantity}
          />
        </View>
        <Text style={styles.fieldLabel}>Unit</Text>
        <ChipPicker value={unit} options={UNIT_CHOICES} onChange={setUnit} />
        <Text style={styles.fieldLabel}>Storage</Text>
        <ChipPicker
          value={storage}
          options={[...STORAGE_ZONES]}
          onChange={(value) => {
            setStorage(value);
            applyGuess(name, value, boughtOn);
          }}
        />
        <Text style={styles.fieldLabel}>Bought on</Text>
        <DateField
          value={boughtOn}
          onChange={(value) => {
            setBoughtOn(value);
            applyGuess(name, storage, value);
          }}
        />
        <Text style={styles.fieldLabel}>Expiry</Text>
        <DateField
          value={expiry}
          onChange={(value) => {
            setExpiryTouched(true);
            setExpiry(value);
          }}
          placeholder="optional"
        />
        {guess && !expiryTouched ? <Text style={styles.guess}>{guess.hint}</Text> : null}
        <Button title="Add to pantry" onPress={handleAdd} />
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
  heading: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 16,
  },
  soonBanner: {
    backgroundColor: '#fef3c7',
    borderRadius: 10,
    color: '#92400e',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  subheading: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  fieldLabel: {
    color: '#6b7280',
    fontSize: 13,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  hint: {
    color: '#4b5563',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  guess: {
    color: '#2f6b4f',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  input: {
    borderColor: '#d1d5db',
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
});
