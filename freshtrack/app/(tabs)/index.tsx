import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { AddStoragePlace } from '@/components/AddStoragePlace';
import { ChipPicker } from '@/components/ChipPicker';
import { Container } from '@/components/Container';
import { DateField } from '@/components/DateField';
import { PantryList } from '@/components/PantryList';
import { StoragePicker } from '@/components/StoragePicker';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { localDateISO, sortByExpiry, useSoonItems } from '@/lib/expiry';
import { guessExpiry } from '@/lib/shelfLife';
import { kindForPlace } from '@/lib/storagePlaces';
import { UNIT_CHOICES } from '@/lib/units';
import { addItem, createPantryItem, isOnHand, PantryItem } from '@/store/pantrySlice';

export default function Home() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const items = useAppSelector((state) =>
    sortByExpiry(state.pantry.items.filter(isOnHand)),
  );
  const soon = useSoonItems(items);
  const customPlaces = useAppSelector((state) => state.storagePlaces.items);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('count');
  const [storage, setStorage] = useState('pantry');
  const [expiry, setExpiry] = useState('');
  const [boughtOn, setBoughtOn] = useState(localDateISO());
  const [expiryTouched, setExpiryTouched] = useState(false);
  const [panel, setPanel] = useState<'menu' | 'lot' | 'place' | null>(null);
  const guess = guessExpiry(name, kindForPlace(storage, customPlaces), boughtOn);

  function applyGuess(nextName: string, nextStorage: string, nextBought: string) {
    if (expiryTouched) {
      return;
    }
    const next = guessExpiry(nextName, kindForPlace(nextStorage, customPlaces), nextBought);
    setExpiry(next?.date ?? '');
  }

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const guessed = guessExpiry(trimmed, kindForPlace(storage, customPlaces), boughtOn);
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
    setPanel(null);
  }

  function openDetails(item: PantryItem) {
    router.push({ pathname: '/details', params: { id: String(item.id) } });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Container>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>What's in the kitchen</Text>
          <Pressable
            onPress={() => setPanel((value) => (value ? null : 'menu'))}
            style={styles.menuButton}
            accessibilityRole="button"
            accessibilityLabel="Add items"
          >
            <Text style={styles.menuIcon}>☰</Text>
            <Text style={styles.menuLabel}>Add</Text>
          </Pressable>
        </View>
        {panel === 'menu' ? (
          <View style={styles.menu}>
            <Pressable onPress={() => setPanel('lot')} style={styles.menuItem}>
              <Text style={styles.menuItemText}>Add a lot</Text>
            </Pressable>
            <Pressable onPress={() => setPanel('place')} style={styles.menuItem}>
              <Text style={styles.menuItemText}>Add a location</Text>
            </Pressable>
          </View>
        ) : null}
        {panel === 'lot' ? (
          <View style={styles.panel}>
            <Text style={styles.subheading}>Add a lot</Text>
            <Text style={styles.hint}>
              Each add is its own package. Two milk jugs with different expiries stay as two rows;
              cooking uses the oldest first. Leave expiry blank and we guess from the food and
              storage. Add a new location from the menu first if it is not in the list yet.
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
            <StoragePicker
              value={storage}
              custom={customPlaces}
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
            <Button title="Cancel" onPress={() => setPanel(null)} style={styles.cancel} />
          </View>
        ) : null}
        {panel === 'place' ? (
          <View style={styles.panel}>
            <Text style={styles.subheading}>Add a location</Text>
            <AddStoragePlace startOpen onClose={() => setPanel(null)} onSaved={() => setPanel(null)} />
          </View>
        ) : null}
        {soon.length > 0 ? (
          <Text style={styles.soonBanner}>
            Use soon ({soon.length}): {soon.map((item) => item.name).join(', ')}
          </Text>
        ) : null}
        <PantryList items={items} onSelect={openDetails} />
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
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  heading: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 0,
    marginRight: 12,
  },
  menuButton: {
    alignItems: 'center',
    borderColor: '#d1d5db',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  menuIcon: {
    fontSize: 20,
    lineHeight: 22,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  menu: {
    backgroundColor: '#f9fafb',
    borderColor: '#e5e7eb',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '600',
  },
  panel: {
    marginBottom: 16,
  },
  cancel: {
    backgroundColor: '#9ca3af',
    marginHorizontal: 0,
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
