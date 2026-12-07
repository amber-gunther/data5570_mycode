import { Pressable, StyleSheet, Text, View } from 'react-native';

import { allPlaces, themeForPlace, type StoragePlace } from '@/lib/storagePlaces';

type StoragePickerProps = {
  value: string;
  custom: StoragePlace[];
  onChange: (value: string) => void;
};

export function StoragePicker({ value, custom, onChange }: StoragePickerProps) {
  const options = allPlaces(custom).map((place) => place.name);
  const chips = options.includes(value) || !value.trim() ? options : [value, ...options];

  return (
    <View style={styles.wrap}>
      {chips.map((option) => {
        const on = option === value;
        const theme = themeForPlace(option, custom);
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            style={[
              styles.chip,
              { backgroundColor: theme.bg, borderColor: theme.border },
              on ? { backgroundColor: theme.chipOn, borderColor: theme.chipOn } : null,
            ]}
          >
            <Text style={[styles.label, { color: on ? '#ffffff' : theme.text }]}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
