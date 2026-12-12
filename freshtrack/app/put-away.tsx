import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Container } from '@/components/Container';
import { StoragePicker } from '@/components/StoragePicker';
import { localDateISO } from '@/lib/expiry';
import { guessExpiry } from '@/lib/shelfLife';
import { kindForPlace, themeForPlace } from '@/lib/storagePlaces';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addItem, createPantryItem } from '@/store/pantrySlice';
import { deleteShopExtra, removeExtraLocal } from '@/store/shopExtrasSlice';
import {
  clearUnpack,
  removeUnpackLine,
  setUnpackPlace,
} from '@/store/storagePlacesSlice';

export default function PutAway() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const unpack = useAppSelector((state) => state.storagePlaces.unpack);
  const custom = useAppSelector((state) => state.storagePlaces.items);
  const today = localDateISO();

  function handleConfirm() {
    const writes = unpack.map((line) => {
      const kind = kindForPlace(line.place, custom);
      const guessed = guessExpiry(line.name, kind, today);
      const payload = {
        name: line.name,
        quantity: line.quantity,
        unit: line.unit,
        storage_zone: line.place,
        expiry_date: guessed?.date ?? null,
        bought_on: today,
      };
      return dispatch(createPantryItem(payload))
        .unwrap()
        .catch(() => {
          dispatch(addItem(payload));
        });
    });
    Promise.all(writes).then(() => {
      for (const line of unpack) {
        for (const id of line.extraIds) {
          dispatch(deleteShopExtra(id))
            .unwrap()
            .catch(() => {
              dispatch(removeExtraLocal(id));
            });
        }
      }
      dispatch(clearUnpack());
      router.replace('/shop');
    });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Put away' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Container>
          <Text style={styles.lede}>
            Choose where each item goes. We guess pantry, fridge, or freezer from the food name
            and fill in an expiry. Change the place if that is wrong.
          </Text>
          {unpack.length === 0 ? (
            <Text style={styles.empty}>Nothing waiting to put away. Tick cart rows on Shop first.</Text>
          ) : (
            unpack.map((line, index) => {
              const theme = themeForPlace(line.place, custom);
              const kind = kindForPlace(line.place, custom);
              const guess = guessExpiry(line.name, kind, today);
              return (
                <View
                  key={`${line.name}-${index}`}
                  style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border }]}
                >
                  <Text style={styles.name}>{line.name}</Text>
                  <Text style={[styles.meta, { color: theme.text }]}>
                    {line.quantity} {line.unit} · put in {line.place}
                    {guess ? ` · use by ${guess.date}` : ''}
                  </Text>
                  <StoragePicker
                    value={line.place}
                    custom={custom}
                    onChange={(place) => dispatch(setUnpackPlace({ index, place }))}
                  />
                  <Button
                    title="Skip this item"
                    onPress={() => dispatch(removeUnpackLine(index))}
                    style={styles.skip}
                  />
                </View>
              );
            })
          )}
          {unpack.length > 0 ? (
            <Button title="These are put away" onPress={handleConfirm} />
          ) : (
            <Button title="Back to shop" onPress={() => router.replace('/shop')} />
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
  lede: {
    color: '#4b5563',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
  empty: {
    color: '#4b5563',
    marginBottom: 16,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    padding: 14,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
  },
  meta: {
    fontSize: 14,
    marginBottom: 10,
    marginTop: 4,
  },
  skip: {
    backgroundColor: '#9ca3af',
    marginBottom: 0,
    marginHorizontal: 0,
    marginTop: 4,
    paddingVertical: 10,
  },
});
