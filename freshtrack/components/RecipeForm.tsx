import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { ChipPicker } from '@/components/ChipPicker';
import { estimateRecipeMacros, macrosAreBlank } from '@/lib/nutrition';
import { UNIT_CHOICES } from '@/lib/units';
import type { RecipeDraft } from '@/store/recipesSlice';

type RecipeFormProps = {
  draft: RecipeDraft;
  onChange: (draft: RecipeDraft) => void;
  onSubmit: () => void;
  submitLabel: string;
};

export function RecipeForm({ draft, onChange, onSubmit, submitLabel }: RecipeFormProps) {
  const [estimating, setEstimating] = useState(false);
  const [estimateNote, setEstimateNote] = useState('');

  function setField<K extends keyof RecipeDraft>(key: K, value: RecipeDraft[K]) {
    onChange({ ...draft, [key]: value });
  }

  async function handleEstimate() {
    setEstimating(true);
    setEstimateNote('');
    try {
      const macros = await estimateRecipeMacros(draft);
      if (macrosAreBlank(macros)) {
        setEstimateNote('Could not estimate macros for these ingredients. Type them in.');
        return;
      }
      onChange({
        ...draft,
        calories: macros.calories === null ? '' : String(macros.calories),
        proteinG: macros.proteinG === null ? '' : String(macros.proteinG),
        carbsG: macros.carbsG === null ? '' : String(macros.carbsG),
        fatG: macros.fatG === null ? '' : String(macros.fatG),
      });
      setEstimateNote('Filled from ingredient amounts and the cooking steps. Edit any number before saving.');
    } catch {
      setEstimateNote('Estimate failed. You can still type macros.');
    } finally {
      setEstimating(false);
    }
  }

  function setIngredient(index: number, field: 'name' | 'quantity' | 'unit', value: string) {
    const ingredients = draft.ingredients.map((line, lineIndex) =>
      lineIndex === index ? { ...line, [field]: value } : line,
    );
    onChange({ ...draft, ingredients });
  }

  function addIngredient() {
    onChange({
      ...draft,
      ingredients: [...draft.ingredients, { name: '', quantity: '', unit: 'count' }],
    });
  }

  function removeIngredient(index: number) {
    onChange({
      ...draft,
      ingredients: draft.ingredients.filter((_, lineIndex) => lineIndex !== index),
    });
  }

  return (
    <View>
      <TextInput
        style={styles.input}
        placeholder="Title"
        value={draft.title}
        onChangeText={(value) => setField('title', value)}
      />
      <TextInput
        style={styles.input}
        placeholder="Servings"
        keyboardType="numeric"
        value={String(draft.servings || '')}
        onChangeText={(value) => setField('servings', Number(value) || 1)}
      />
      <TextInput
        style={[styles.input, styles.notes]}
        placeholder="Notes and steps (optional)"
        multiline
        value={draft.notes}
        onChangeText={(value) => setField('notes', value)}
      />
      <Text style={styles.subheading}>Macros per serving</Text>
      <Text style={styles.hint}>
        Leave blank to estimate from ingredient amounts and the cooking steps, or type your own
        numbers.
      </Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.half]}
          placeholder="kcal"
          keyboardType="numeric"
          value={draft.calories}
          onChangeText={(value) => setField('calories', value)}
        />
        <TextInput
          style={[styles.input, styles.half]}
          placeholder="protein g"
          keyboardType="numeric"
          value={draft.proteinG}
          onChangeText={(value) => setField('proteinG', value)}
        />
      </View>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.half]}
          placeholder="carbs g"
          keyboardType="numeric"
          value={draft.carbsG}
          onChangeText={(value) => setField('carbsG', value)}
        />
        <TextInput
          style={[styles.input, styles.half]}
          placeholder="fat g"
          keyboardType="numeric"
          value={draft.fatG}
          onChangeText={(value) => setField('fatG', value)}
        />
      </View>
      <Button
        title={estimating ? 'Estimating…' : 'Estimate macros'}
        onPress={handleEstimate}
        disabled={estimating}
      />
      {estimateNote ? <Text style={styles.hint}>{estimateNote}</Text> : null}
      <Text style={styles.subheading}>Ingredients</Text>
      {draft.ingredients.map((line, index) => (
        <View key={index} style={styles.ingredient}>
          <TextInput
            style={styles.input}
            placeholder="Name"
            value={line.name}
            onChangeText={(value) => setIngredient(index, 'name', value)}
          />
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.half]}
              placeholder="Qty"
              keyboardType="numeric"
              value={line.quantity}
              onChangeText={(value) => setIngredient(index, 'quantity', value)}
            />
          </View>
          <ChipPicker
            value={line.unit}
            options={UNIT_CHOICES}
            onChange={(value) => setIngredient(index, 'unit', value)}
          />
          {draft.ingredients.length > 1 ? (
            <Button title="Remove line" onPress={() => removeIngredient(index)} />
          ) : null}
        </View>
      ))}
      <Button title="Add ingredient" onPress={addIngredient} />
      <Button title={submitLabel} onPress={onSubmit} />
    </View>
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
  notes: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  hint: {
    color: '#4b5563',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  subheading: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 8,
  },
  ingredient: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
});
