import { localDateISO } from '@/lib/expiry';

export const STORAGE_ZONES = ['pantry', 'fridge', 'freezer'] as const;
export type StorageZone = (typeof STORAGE_ZONES)[number];

type ShelfRule = {
  keys: string[];
  pantry: number;
  fridge: number;
  freezer: number;
};

// Rough household guidance, not USDA precision.
const RULES: ShelfRule[] = [
  { keys: ['peanut butter'], pantry: 90, fridge: 90, freezer: 180 },
  { keys: ['milk', 'yogurt', 'cream', 'half and half'], pantry: 1, fridge: 7, freezer: 30 },
  { keys: ['egg'], pantry: 7, fridge: 21, freezer: 90 },
  { keys: ['bread', 'bagel', 'loaf', 'bun', 'tortilla'], pantry: 5, fridge: 7, freezer: 90 },
  { keys: ['cheese'], pantry: 3, fridge: 14, freezer: 60 },
  { keys: ['butter'], pantry: 7, fridge: 30, freezer: 90 },
  { keys: ['chicken', 'beef', 'pork', 'turkey', 'meat', 'fish', 'salmon'], pantry: 1, fridge: 2, freezer: 90 },
  { keys: ['leftover', 'sandwich'], pantry: 1, fridge: 3, freezer: 30 },
  { keys: ['lettuce', 'spinach', 'salad', 'berry', 'berries', 'banana', 'apple', 'produce'], pantry: 4, fridge: 7, freezer: 60 },
  { keys: ['oat', 'flour', 'rice', 'pasta', 'cereal'], pantry: 180, fridge: 180, freezer: 365 },
  { keys: ['jelly', 'jam'], pantry: 180, fridge: 60, freezer: 180 },
];

const FALLBACK: Omit<ShelfRule, 'keys'> = { pantry: 14, fridge: 5, freezer: 90 };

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

export function guessExpiry(name: string, storageZone: string, boughtOn: string) {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  const rule = matchRule(trimmed) ?? FALLBACK;
  const days = zoneDays(rule, storageZone);
  const start = boughtOn.trim() || localDateISO();
  return {
    date: addDays(start, days),
    days,
    hint: `Typically lasts about ${days} day${days === 1 ? '' : 's'} in the ${storageZone || 'pantry'}.`,
  };
}
