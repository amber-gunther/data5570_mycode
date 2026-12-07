import { Pressable, StyleSheet, Text, View } from 'react-native';

type ChipPickerProps = {
  value: string;
  options: string[];
  onChange: (value: string) => void;
};

export function ChipPicker({ value, options, onChange }: ChipPickerProps) {
  const chips = options.includes(value) || !value.trim() ? options : [value, ...options];

  return (
    <View style={styles.wrap}>
      {chips.map((option) => {
        const on = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            style={[styles.chip, on ? styles.chipOn : null]}
          >
            <Text style={[styles.label, on ? styles.labelOn : null]}>{option}</Text>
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
    backgroundColor: '#f3f4f6',
    borderColor: '#d1d5db',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipOn: {
    backgroundColor: '#2f6b4f',
    borderColor: '#2f6b4f',
  },
  label: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '600',
  },
  labelOn: {
    color: '#ffffff',
  },
});
