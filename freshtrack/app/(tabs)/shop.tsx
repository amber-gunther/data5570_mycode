import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Container } from '@/components/Container';
import { localDateISO } from '@/lib/expiry';
import { formatShopQty, shopList } from '@/lib/shopList';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addItem, createPantryItem, isOnHand } from '@/store/pantrySlice';
import { toggleSelected } from '@/store/recipesSlice';
import {
  addExtraLocal,
  createShopExtra,
  deleteShopExtra,
  removeExtraLocal,
  type ShopExtra,
} from '@/store/shopExtrasSlice';

function ExtraRow({
  extra,
  onRemove,
}: {
  extra: ShopExtra;
  onRemove: (id: number) => void;
}) {
  return (
    <View style={styles.extraRow}>
      <View style={styles.copy}>
        <Text style={styles.name}>{extra.name}</Text>
        <Text style={styles.meta}>
          {extra.quantity} {extra.unit}
        </Text>
      </View>
      <Button title="Remove" onPress={() => onRemove(extra.id)} style={styles.remove} />
    </View>
  );
}

export default function Shop() {
  const dispatch = useAppDispatch();
  const recipes = useAppSelector((state) => state.recipes.items);
  const selectedIds = useAppSelector((state) => state.recipes.selectedIds);
  const extras = useAppSelector((state) => state.shopExtras.items);
  const pantryAll = useAppSelector((state) => state.pantry.items);
  const pantryItems = pantryAll.filter(isOnHand);
  const selected = recipes.filter((recipe) => selectedIds.includes(recipe.id));
  const lines = shopList(selected, pantryItems, extras);
  const thisTrip = extras.filter((extra) => !extra.keepOnHand);
  const staples = extras.filter((extra) => extra.keepOnHand);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('count');
  const [keepOnHand, setKeepOnHand] = useState(false);

  function handleAddExtra() {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const payload = {
      name: trimmed,
      quantity: quantity.trim() || '1',
      unit: unit.trim() || 'count',
      keepOnHand,
    };
    dispatch(createShopExtra(payload))
      .unwrap()
      .catch(() => {
        dispatch(addExtraLocal(payload));
      });
    setName('');
    setQuantity('');
    setUnit('count');
    setKeepOnHand(false);
  }

  function handleRemoveExtra(id: number) {
    dispatch(deleteShopExtra(id))
      .unwrap()
      .catch(() => {
        dispatch(removeExtraLocal(id));
      });
  }

  function handleBought() {
    const pantryWrites = lines.map((line) => {
      const payload = {
        name: line.name,
        quantity: String(line.buy),
        unit: line.unit,
        storage_zone: 'pantry',
        expiry_date: null as string | null,
        bought_on: localDateISO(),
      };
      return dispatch(createPantryItem(payload))
        .unwrap()
        .catch(() => {
          dispatch(addItem(payload));
        });
    });
    Promise.all(pantryWrites).then(() => {
      for (const extra of thisTrip) {
        handleRemoveExtra(extra.id);
      }
    });
  }

  let emptyCopy = 'Select a recipe or add something to the list.';
  if (selected.length > 0 || staples.length > 0) {
    emptyCopy =
      thisTrip.length > 0
        ? 'You already have everything for the recipes and staples. One-off items still show above.'
        : selected.length > 0
          ? 'You already have everything for this list.'
          : 'You already have your keep-on-hand items.';
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Container>
        <Text style={styles.heading}>Shopping list</Text>
        <Text style={styles.lede}>
          Pick recipes, jot a one-off like an extra loaf of bread, or mark staples to keep on hand.
          Buy is recipes and staples you are short on, plus every this-trip item.
        </Text>
        {recipes.map((recipe) => {
          const on = selectedIds.includes(recipe.id);
          return (
            <Button
              key={recipe.id}
              title={on ? `✓ ${recipe.title}` : recipe.title}
              onPress={() => dispatch(toggleSelected(recipe.id))}
              style={on ? styles.picked : styles.unpicked}
            />
          );
        })}

        <Text style={styles.subheading}>Add to the list</Text>
        <TextInput
          style={styles.input}
          placeholder="Name (e.g. bread)"
          value={name}
          onChangeText={setName}
        />
        <View style={styles.qtyRow}>
          <TextInput
            style={[styles.input, styles.half]}
            placeholder="Qty"
            keyboardType="numeric"
            value={quantity}
            onChangeText={setQuantity}
          />
          <TextInput
            style={[styles.input, styles.half]}
            placeholder="Unit"
            value={unit}
            onChangeText={setUnit}
          />
        </View>
        <Pressable
          onPress={() => setKeepOnHand((value) => !value)}
          style={styles.checkRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: keepOnHand }}
        >
          <View style={[styles.checkbox, keepOnHand ? styles.checkboxOn : null]}>
            {keepOnHand ? <Text style={styles.checkMark}>✓</Text> : null}
          </View>
          <Text style={styles.checkLabel}>Keep on hand (restock next time)</Text>
        </Pressable>
        <Button title="Add to shopping list" onPress={handleAddExtra} style={styles.add} />

        {thisTrip.length > 0 ? (
          <>
            <Text style={styles.subheading}>This trip</Text>
            <Text style={styles.hint}>One-offs. They leave the list after you buy them.</Text>
            {thisTrip.map((extra) => (
              <ExtraRow key={extra.id} extra={extra} onRemove={handleRemoveExtra} />
            ))}
          </>
        ) : null}

        <Text style={styles.subheading}>Keep on hand</Text>
        <Text style={styles.hint}>
          Bagels, snacks, and other staples stay here. They show under Buy when the pantry is short.
        </Text>
        {staples.map((extra) => (
          <ExtraRow key={extra.id} extra={extra} onRemove={handleRemoveExtra} />
        ))}

        <Text style={styles.subheading}>Buy</Text>
        {lines.length === 0 ? (
          <Text style={styles.empty}>{emptyCopy}</Text>
        ) : (
          lines.map((line) => (
            <View key={`${line.name}-${line.unit}`} style={styles.row}>
              <View style={styles.copy}>
                <Text style={styles.name}>{line.name}</Text>
                <Text style={styles.meta}>
                  {formatShopQty(line)} · have {line.have} {line.unit} · {line.recipeTitles.join(', ')}
                </Text>
              </View>
            </View>
          ))
        )}
        {lines.length > 0 ? (
          <Button title="I bought this (add lots)" onPress={handleBought} />
        ) : null}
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
    marginBottom: 8,
  },
  lede: {
    color: '#4b5563',
    fontSize: 15,
    marginBottom: 16,
  },
  subheading: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 16,
  },
  hint: {
    color: '#4b5563',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  empty: {
    color: '#4b5563',
    marginBottom: 12,
  },
  row: {
    backgroundColor: '#f4f7f4',
    borderRadius: 12,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  extraRow: {
    alignItems: 'center',
    backgroundColor: '#f4f7f4',
    borderRadius: 12,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  copy: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  meta: {
    color: '#4b5563',
    fontSize: 14,
    marginTop: 4,
  },
  picked: {
    backgroundColor: '#2f6b4f',
    marginHorizontal: 0,
    marginBottom: 8,
  },
  unpicked: {
    backgroundColor: '#9ca3af',
    marginHorizontal: 0,
    marginBottom: 8,
  },
  add: {
    marginHorizontal: 0,
    marginBottom: 8,
  },
  remove: {
    backgroundColor: '#9ca3af',
    marginBottom: 0,
    marginHorizontal: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
  qtyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  checkRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  checkbox: {
    alignItems: 'center',
    borderColor: '#9ca3af',
    borderRadius: 6,
    borderWidth: 2,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  checkboxOn: {
    backgroundColor: '#2f6b4f',
    borderColor: '#2f6b4f',
  },
  checkMark: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 16,
  },
  checkLabel: {
    color: '#111827',
    flex: 1,
    fontSize: 15,
  },
});
