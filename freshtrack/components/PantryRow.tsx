import { Pressable, StyleSheet, Text, View } from 'react-native';

import { expiryBucket } from '@/lib/expiry';
import { themeForPlace } from '@/lib/storagePlaces';
import type { PantryItem } from '@/store/pantrySlice';
import { useAppSelector } from '@/store/hooks';

type PantryRowProps = {
  item: PantryItem;
  onPress: (item: PantryItem) => void;
};

export function PantryRow({ item, onPress }: PantryRowProps) {
  const custom = useAppSelector((state) => state.storagePlaces.items);
  const theme = themeForPlace(item.storage_zone, custom);
  const bucket = expiryBucket(item);
  const urgency =
    bucket === 'past' ? 'Expired' : bucket === 'critical' ? 'Use in 48h' : bucket === 'soon' ? 'Use this week' : '';

  return (
    <Pressable
      onPress={() => onPress(item)}
      style={[styles.row, { backgroundColor: theme.bg, borderColor: theme.border, borderWidth: 1 }]}
    >
      <View style={styles.copy}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={[styles.meta, { color: theme.text }]}>
          {item.quantity} {item.unit} · {item.storage_zone}
          {item.bought_on ? ` · bought ${item.bought_on}` : ''}
          {item.expiry_date ? ` · use by ${item.expiry_date}` : ''}
          {urgency ? ` · ${urgency}` : ''}
        </Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    backgroundColor: '#dcfce7',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  copy: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '600',
  },
  meta: {
    color: '#4b5563',
    fontSize: 14,
    marginTop: 4,
  },
  chevron: {
    color: '#6b7280',
    fontSize: 24,
    marginLeft: 8,
  },
});
