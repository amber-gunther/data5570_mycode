export const STORAGE_KINDS = ['pantry', 'fridge', 'freezer'] as const;
export type StorageKind = (typeof STORAGE_KINDS)[number];

export type StoragePlace = {
  id: number;
  name: string;
  kind: StorageKind;
};

export const DEFAULT_PLACES: StoragePlace[] = [
  { id: -1, name: 'pantry', kind: 'pantry' },
  { id: -2, name: 'fridge', kind: 'fridge' },
  { id: -3, name: 'freezer', kind: 'freezer' },
];

export const KIND_THEME: Record<
  StorageKind,
  { bg: string; border: string; text: string; chipOn: string }
> = {
  pantry: { bg: '#dcfce7', border: '#86efac', text: '#166534', chipOn: '#15803d' },
  fridge: { bg: '#c7d2fe', border: '#818cf8', text: '#312e81', chipOn: '#4338ca' },
  freezer: { bg: '#cffafe', border: '#22d3ee', text: '#155e75', chipOn: '#0e7490' },
};

export function isKind(value: string): value is StorageKind {
  return STORAGE_KINDS.includes(value as StorageKind);
}

export function allPlaces(custom: StoragePlace[]) {
  const extras = custom.filter(
    (place) => !DEFAULT_PLACES.some((row) => row.name.toLowerCase() === place.name.toLowerCase()),
  );
  return [...DEFAULT_PLACES, ...extras];
}

export function kindForPlace(place: string, custom: StoragePlace[] = []): StorageKind {
  const n = place.trim().toLowerCase();
  if (isKind(n)) {
    return n;
  }
  const hit = allPlaces(custom).find((row) => row.name.toLowerCase() === n);
  if (hit) {
    return hit.kind;
  }
  if (n.includes('freezer')) {
    return 'freezer';
  }
  if (n.includes('fridge') || n.includes('refrigerator') || n.includes('cooler')) {
    return 'fridge';
  }
  return 'pantry';
}

export function themeForPlace(place: string, custom: StoragePlace[] = []) {
  return KIND_THEME[kindForPlace(place, custom)];
}
