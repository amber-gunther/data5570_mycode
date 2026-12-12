import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { StoragePicker } from '@/components/StoragePicker';
import { type StorageKind } from '@/lib/storagePlaces';
import { useAppDispatch } from '@/store/hooks';
import { addPlaceLocal, createStoragePlace } from '@/store/storagePlacesSlice';

type AddStoragePlaceProps = {
  startOpen?: boolean;
  onClose?: () => void;
  onSaved?: () => void;
};

export function AddStoragePlace({ startOpen = false, onClose, onSaved }: AddStoragePlaceProps) {
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(startOpen);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<StorageKind>('fridge');

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const payload = { name: trimmed, kind };
    dispatch(createStoragePlace(payload))
      .unwrap()
      .catch(() => {
        dispatch(addPlaceLocal(payload));
      });
    setName('');
    setKind('fridge');
    setOpen(false);
    onSaved?.();
  }

  function handleClose() {
    setOpen(false);
    onClose?.();
  }

  if (!open) {
    return <Button title="Add a storage place" onPress={() => setOpen(true)} style={styles.toggle} />;
  }

  return (
    <View style={styles.box}>
      <Text style={styles.hint}>
        Give it a name (for example, mini fridge) and pick pantry, fridge, or freezer. Expiry
        guesses follow that kind, so a mini fridge still uses fridge times.
      </Text>
      <TextInput style={styles.input} placeholder="Name (e.g. mini fridge)" value={name} onChangeText={setName} />
      <Text style={styles.label}>Kind</Text>
      <StoragePicker value={kind} custom={[]} onChange={(value) => setKind(value as StorageKind)} />
      <Button title="Save place" onPress={handleAdd} />
      <Button title="Cancel" onPress={handleClose} style={styles.cancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: {
    backgroundColor: '#6b7280',
    marginHorizontal: 0,
    marginBottom: 12,
  },
  box: {
    marginBottom: 12,
  },
  hint: {
    color: '#4b5563',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  label: {
    color: '#6b7280',
    fontSize: 13,
    marginBottom: 6,
    textTransform: 'uppercase',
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
  cancel: {
    backgroundColor: '#9ca3af',
    marginHorizontal: 0,
  },
});
