import { daysUntilExpiry } from '@/lib/expiry';
import { guessExpiry, guessStorageZone } from '@/lib/shelfLife';
import type { PantryItem } from '@/store/pantrySlice';

export function alertWindowDays(lifespanDays: number) {
  const span = Number.isFinite(lifespanDays) && lifespanDays > 0 ? lifespanDays : 14;
  return Math.min(5, Math.max(1, Math.round(span * 0.2)));
}

export function lifespanDays(item: Pick<PantryItem, 'name' | 'storage_zone' | 'bought_on' | 'expiry_date'>) {
  if (item.bought_on && item.expiry_date) {
    const bought = Date.parse(`${item.bought_on}T00:00:00`);
    const expiry = Date.parse(`${item.expiry_date}T00:00:00`);
    if (Number.isFinite(bought) && Number.isFinite(expiry) && expiry >= bought) {
      return Math.max(1, Math.round((expiry - bought) / (24 * 60 * 60 * 1000)));
    }
  }
  const zone = item.storage_zone || guessStorageZone(item.name);
  return guessExpiry(item.name, zone, item.bought_on || '')?.days ?? 14;
}

export function shouldEmailExpiry(item: PantryItem, today = new Date()) {
  const daysLeft = daysUntilExpiry(item.expiry_date, today);
  if (daysLeft === null) {
    return false;
  }
  if (daysLeft < 0) {
    return true;
  }
  return daysLeft <= alertWindowDays(lifespanDays(item));
}

export function expiryDigestItems(items: PantryItem[], today = new Date()) {
  return items
    .filter((item) => item.status === 'active' && shouldEmailExpiry(item, today))
    .sort((a, b) => (daysUntilExpiry(a.expiry_date, today) ?? 99) - (daysUntilExpiry(b.expiry_date, today) ?? 99));
}
