import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { ChipPicker } from '@/components/ChipPicker';
import { Container } from '@/components/Container';
import { UNIT_CHOICES } from '@/lib/units';
import { formatQty, namesMatch, parseQty, scaleRecipe } from '@/lib/matchPantry';
import { guessStorageZone } from '@/lib/shelfLife';
import { shopList, type ShopLine } from '@/lib/shopList';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { isOnHand } from '@/store/pantrySlice';
import { setUnpack } from '@/store/storagePlacesSlice';
import { toggleSelected } from '@/store/recipesSlice';
import {
  addExtraLocal,
  createShopExtra,
  deleteShopExtra,
  removeExtraLocal,
  type ShopExtra,
} from '@/store/shopExtrasSlice';

function lineKey(line: ShopLine) {
  return `${line.name.toLowerCase()}|${line.unit.toLowerCase()}`;
}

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
  const router = useRouter();
  const recipes = useAppSelector((state) => state.recipes.items);
  const selectedIds = useAppSelector((state) => state.recipes.selectedIds);
  const shopServings = useAppSelector((state) => state.recipes.shopServings);
  const extras = useAppSelector((state) => state.shopExtras.items);
  const pantryAll = useAppSelector((state) => state.pantry.items);
  const pantryItems = pantryAll.filter(isOnHand);
  const selected = recipes
    .filter((recipe) => selectedIds.includes(recipe.id))
    .map((recipe) => scaleRecipe(recipe, shopServings[recipe.id] ?? recipe.servings));
  const lines = shopList(selected, pantryItems, extras);
  const thisTrip = extras.filter((extra) => !extra.keepOnHand);
  const staples = extras.filter((extra) => extra.keepOnHand);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('each');
  const [keepOnHand, setKeepOnHand] = useState(false);
  const [inCart, setInCart] = useState<Record<string, boolean>>({});
  const [buyQty, setBuyQty] = useState<Record<string, string>>({});
  const [buyUnit, setBuyUnit] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const lineSignature = lines.map((line) => `${lineKey(line)}:${line.buy}`).join(';');
  const visibleLines = lines.filter((line) => !skipped[lineKey(line)]);

  useEffect(() => {
    setInCart((prev) => {
      const next: Record<string, boolean> = {};
      for (const line of lines) {
        const key = lineKey(line);
        next[key] = prev[key] ?? false;
      }
      return next;
    });
    setBuyQty((prev) => {
      const next: Record<string, string> = {};
      for (const line of lines) {
        const key = lineKey(line);
        next[key] = prev[key] ?? String(line.buy);
      }
      return next;
    });
    setBuyUnit((prev) => {
      const next: Record<string, string> = {};
      for (const line of lines) {
        const key = lineKey(line);
        next[key] = prev[key] ?? line.unit;
      }
      return next;
    });
  }, [lineSignature]);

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
    setUnit('each');
    setKeepOnHand(false);
  }

  function handleRemoveExtra(id: number) {
    dispatch(deleteShopExtra(id))
      .unwrap()
      .catch(() => {
        dispatch(removeExtraLocal(id));
      });
  }

  function qtyToBuy(line: ShopLine) {
    const typed = parseQty(buyQty[lineKey(line)] ?? '');
    if (Number.isFinite(typed) && typed > 0) {
      return String(typed);
    }
    return String(line.buy);
  }

  function unitToBuy(line: ShopLine) {
    const typed = (buyUnit[lineKey(line)] ?? '').trim();
    return typed || line.unit;
  }

  function matchingThisTrip(line: ShopLine) {
    return thisTrip.filter((extra) => namesMatch(extra.name, line.name));
  }

  function handleSkip(line: ShopLine) {
    const key = lineKey(line);
    setSkipped((prev) => ({ ...prev, [key]: true }));
    setInCart((prev) => ({ ...prev, [key]: false }));
    for (const extra of matchingThisTrip(line)) {
      handleRemoveExtra(extra.id);
    }
  }

  function handleBought() {
    const bought = visibleLines.filter((line) => inCart[lineKey(line)]);
    if (bought.length === 0) {
      return;
    }
    dispatch(
      setUnpack(
        bought.map((line) => ({
          name: line.name,
          quantity: qtyToBuy(line),
          unit: unitToBuy(line),
          place: guessStorageZone(line.name),
          extraIds: matchingThisTrip(line).map((extra) => extra.id),
        })),
      ),
    );
    setInCart({});
    router.push('/put-away');
  }

  let emptyCopy = 'Select a recipe or add something to the list.';
  if (visibleLines.length === 0 && lines.length > 0) {
    emptyCopy = 'Remaining Buy rows are skipped. Un-pick a recipe to drop recipe items for good.';
  } else if (selected.length > 0 || staples.length > 0) {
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
          Tick items as they go in the cart. Recipes seed the Buy list; change the pack size and
          unit to whatever is on the shelf (2 Tbsp of peanut butter can become 40 oz). Use each for
          bananas and other whole foods. I bought this opens Put away. Skip if the store is out.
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
        </View>
        <ChipPicker value={unit} options={UNIT_CHOICES} onChange={setUnit} />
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
        {visibleLines.length === 0 ? (
          <Text style={styles.empty}>{emptyCopy}</Text>
        ) : (
          visibleLines.map((line) => {
            const key = lineKey(line);
            const checked = Boolean(inCart[key]);
            return (
              <View key={key} style={[styles.row, checked ? styles.rowChecked : null]}>
                <Pressable
                  onPress={() => setInCart((prev) => ({ ...prev, [key]: !checked }))}
                  style={styles.cartCheck}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={`In cart: ${line.name}`}
                >
                  <View style={[styles.checkbox, checked ? styles.checkboxOn : null]}>
                    {checked ? <Text style={styles.checkMark}>✓</Text> : null}
                  </View>
                </Pressable>
                <View style={styles.copy}>
                  <Text style={styles.name}>{line.name}</Text>
                  <Text style={styles.meta}>
                    need {formatQty(line.buy)} {line.unit} · have {line.have} {line.unit} ·{' '}
                    {line.recipeTitles.join(', ')}
                  </Text>
                  <View style={styles.buyQtyRow}>
                    <Text style={styles.buyQtyLabel}>Buy</Text>
                    <TextInput
                      style={styles.buyQtyInput}
                      keyboardType="numeric"
                      value={buyQty[key] ?? String(line.buy)}
                      onChangeText={(value) =>
                        setBuyQty((prev) => ({ ...prev, [key]: value }))
                      }
                    />
                  </View>
                  <ChipPicker
                    value={buyUnit[key] ?? line.unit}
                    options={UNIT_CHOICES}
                    onChange={(value) => setBuyUnit((prev) => ({ ...prev, [key]: value }))}
                  />
                  <Button title="Skip" onPress={() => handleSkip(line)} style={styles.skip} />
                </View>
              </View>
            );
          })
        )}
        {visibleLines.some((line) => inCart[lineKey(line)]) ? (
          <Button title="I bought this (put away)" onPress={handleBought} />
        ) : visibleLines.length > 0 ? (
          <Text style={styles.empty}>Tick what went in the cart, then add those lots.</Text>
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
    alignItems: 'flex-start',
    backgroundColor: '#f4f7f4',
    borderRadius: 12,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowChecked: {
    backgroundColor: '#e7eee8',
  },
  cartCheck: {
    paddingTop: 2,
  },
  buyQtyRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  buyQtyLabel: {
    color: '#4b5563',
    fontSize: 14,
  },
  buyQtyInput: {
    borderColor: '#d1d5db',
    borderRadius: 8,
    borderWidth: 1,
    fontSize: 16,
    minWidth: 72,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: 'center',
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
  skip: {
    alignSelf: 'flex-start',
    backgroundColor: '#9ca3af',
    marginBottom: 0,
    marginHorizontal: 0,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
