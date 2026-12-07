import { createElement } from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';

type DateFieldProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

export function DateField({ value, onChange, placeholder }: DateFieldProps) {
  if (Platform.OS === 'web') {
    return createElement('input', {
      type: 'date',
      value,
      placeholder: placeholder ?? 'YYYY-MM-DD',
      onChange: (event: { target: { value: string } }) => onChange(event.target.value),
      style: {
        borderColor: '#d1d5db',
        borderRadius: 10,
        borderStyle: 'solid',
        borderWidth: 1,
        boxSizing: 'border-box',
        fontSize: 16,
        marginBottom: 10,
        padding: '10px 12px',
        width: '100%',
      },
    });
  }

  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder ?? 'YYYY-MM-DD'}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderColor: '#d1d5db',
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
