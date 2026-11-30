import { formatQty, namesMatch, parseQty } from '@/lib/matchPantry';
import { convertQuantity } from '@/lib/units';
import { isOnHand, type PantryItem } from '@/store/pantrySlice';
import type { Recipe } from '@/store/recipesSlice';
import type { ShopExtra } from '@/store/shopExtrasSlice';

export const KEEP_ON_HAND = 'Keep on hand';
export const THIS_TRIP = 'This trip';

export type ShopLine = {
  name: string;
  unit: string;
  need: number;
  once: number;
  have: number;
  buy: number;
  recipeTitles: string[];
};

function pantryHave(name: string, unit: string, items: PantryItem[]) {
  let total = 0;
  for (const item of items) {
    if (!isOnHand(item) || !namesMatch(name, item.name)) {
      continue;
    }
    const qty = parseQty(item.quantity);
    if (!Number.isFinite(qty)) {
      continue;
    }
    const converted = convertQuantity(qty, item.unit, unit);
    if (converted === null) {
      continue;
    }
    total += converted;
  }
  return total;
}

function addNeed(
  buckets: Record<string, ShopLine>,
  items: PantryItem[],
  name: string,
  quantity: string,
  unit: string,
  source: string,
  mode: 'net' | 'once',
) {
  const amount = parseQty(quantity);
  if (!Number.isFinite(amount) || amount <= 0) {
    return;
  }
  const key = `${name.toLowerCase()}|${unit.toLowerCase()}`;
  const existing = buckets[key];
  if (existing) {
    if (mode === 'once') {
      existing.once += amount;
    } else {
      existing.need += amount;
    }
    if (!existing.recipeTitles.includes(source)) {
      existing.recipeTitles.push(source);
    }
    return;
  }
  buckets[key] = {
    name,
    unit,
    need: mode === 'net' ? amount : 0,
    once: mode === 'once' ? amount : 0,
    have: pantryHave(name, unit, items),
    buy: 0,
    recipeTitles: [source],
  };
}

export function shopList(
  recipes: Recipe[],
  items: PantryItem[],
  extras: ShopExtra[] = [],
): ShopLine[] {
  const buckets: Record<string, ShopLine> = {};

  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      addNeed(
        buckets,
        items,
        ingredient.name,
        ingredient.quantity,
        ingredient.unit,
        recipe.title,
        'net',
      );
    }
  }

  for (const extra of extras) {
    addNeed(
      buckets,
      items,
      extra.name,
      extra.quantity,
      extra.unit,
      extra.keepOnHand ? KEEP_ON_HAND : THIS_TRIP,
      extra.keepOnHand ? 'net' : 'once',
    );
  }

  return Object.values(buckets)
    .map((line) => {
      const need = Math.round(line.need * 100) / 100;
      const once = Math.round(line.once * 100) / 100;
      const have = Math.round(line.have * 100) / 100;
      const restock = Math.max(0, Math.round((need - have) * 100) / 100);
      return {
        ...line,
        need,
        once,
        have,
        buy: Math.round((restock + once) * 100) / 100,
      };
    })
    .filter((line) => line.buy > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatShopQty(line: ShopLine) {
  return `${formatQty(line.buy)} ${line.unit}`;
}
