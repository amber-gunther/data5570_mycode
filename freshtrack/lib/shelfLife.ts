import { localDateISO } from '@/lib/expiry';

export const STORAGE_ZONES = ['pantry', 'fridge', 'freezer'] as const;
export type StorageZone = (typeof STORAGE_ZONES)[number];

type ShelfRule = {
  keys: string[];
  usual: StorageZone;
  pantry: number;
  fridge: number;
  freezer: number;
};

// Rough household guidance, not USDA precision.
const RULES: ShelfRule[] = [
  { keys: ['ice cream', 'frozen'], usual: 'freezer', pantry: 1, fridge: 2, freezer: 90 },
  { keys: ['peanut butter'], usual: 'pantry', pantry: 90, fridge: 90, freezer: 180 },
  { keys: ['milk', 'yogurt', 'cream', 'half and half'], usual: 'fridge', pantry: 1, fridge: 7, freezer: 30 },
  { keys: ['egg'], usual: 'fridge', pantry: 7, fridge: 21, freezer: 90 },
  { keys: ['bread', 'bagel', 'loaf', 'bun', 'tortilla'], usual: 'pantry', pantry: 5, fridge: 7, freezer: 90 },
  { keys: ['cheese'], usual: 'fridge', pantry: 3, fridge: 14, freezer: 60 },
  { keys: ['butter'], usual: 'fridge', pantry: 7, fridge: 30, freezer: 90 },
  { keys: ['chicken', 'beef', 'pork', 'turkey', 'meat', 'fish', 'salmon'], usual: 'fridge', pantry: 1, fridge: 2, freezer: 90 },
  { keys: ['leftover', 'sandwich'], usual: 'fridge', pantry: 1, fridge: 3, freezer: 30 },
  {
    keys: ['lettuce', 'spinach', 'salad', 'berry', 'berries', 'banana', 'apple', 'produce', 'grape', 'tomato'],
    usual: 'fridge',
    pantry: 4,
    fridge: 7,
    freezer: 60,
  },
  { keys: ['potato', 'onion', 'garlic'], usual: 'pantry', pantry: 30, fridge: 60, freezer: 180 },
  { keys: ['oat', 'flour', 'rice', 'pasta', 'cereal', 'sugar', 'bean', 'oil', 'coffee'], usual: 'pantry', pantry: 180, fridge: 180, freezer: 365 },
  { keys: ['jelly', 'jam'], usual: 'pantry', pantry: 180, fridge: 60, freezer: 180 },
  { keys: ['juice', 'mayo', 'mayonnaise'], usual: 'fridge', pantry: 3, fridge: 14, freezer: 60 },
];

const FALLBACK: Omit<ShelfRule, 'keys'> = { usual: 'pantry', pantry: 14, fridge: 5, freezer: 90 };

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function addDays(iso: string, days: number) {
  const stamp = Date.parse(`${iso}T00:00:00`);
  if (!Number.isFinite(stamp)) {
    return localDateISO();
  }
  const next = new Date(stamp);
  next.setDate(next.getDate() + days);
  return localDateISO(next);
}

function hasKey(name: string, key: string) {
  const haystack = ` ${normalize(name)} `;
  const needle = normalize(key);
  return haystack.includes(` ${needle} `) || haystack.includes(` ${needle}s `);
}

function matchRule(name: string) {
  return RULES.find((rule) => rule.keys.some((key) => hasKey(name, key)));
}

function zoneDays(rule: Omit<ShelfRule, 'keys'>, zone: string) {
  if (zone === 'fridge') {
    return rule.fridge;
  }
  if (zone === 'freezer') {
    return rule.freezer;
  }
  return rule.pantry;
}

export function guessStorageZone(name: string): StorageZone {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'pantry';
  }
  const n = normalize(trimmed);
  if (n.includes('frozen') || n.includes('ice cream')) {
    return 'freezer';
  }
  return (matchRule(trimmed) ?? FALLBACK).usual;
}

export function guessExpiry(name: string, storageZone: string, boughtOn: string) {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  const rule = matchRule(trimmed) ?? FALLBACK;
  const zone = storageZone.trim() || guessStorageZone(trimmed);
  const days = zoneDays(rule, zone);
  const start = boughtOn.trim() || localDateISO();
  return {
    date: addDays(start, days),
    days,
    hint: `Typically lasts about ${days} day${days === 1 ? '' : 's'} in the ${zone}.`,
  };
}
