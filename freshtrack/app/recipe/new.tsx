import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { ChipPicker } from '@/components/ChipPicker';
import { Container } from '@/components/Container';
import { RecipeForm } from '@/components/RecipeForm';
import { catalogFacets, filterCatalog, MEAT_FILTERS, type MealSearchHit } from '@/lib/mealdb';
import { hasSpoonacularKey, lookupOnlineRecipe, searchRecipes } from '@/lib/recipeSearch';
import {
  cookingAdjustment,
  ensureRecipeMacros,
  estimateRecipeMacros,
  formatMacros,
  macrosAreBlank,
} from '@/lib/nutrition';
import { useAppDispatch } from '@/store/hooks';
import { addRecipeLocal, createRecipe, type RecipeDraft } from '@/store/recipesSlice';

const PAGE_SIZE = 30;

const emptyDraft: RecipeDraft = {
  title: '',
  notes: '',
  servings: 1,
  calories: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  ingredients: [{ name: '', quantity: '', unit: 'count' }],
};

type Step = 'choose' | 'type' | 'search' | 'preview';

export default function NewRecipe() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const [step, setStep] = useState<Step>('choose');
  const [draft, setDraft] = useState<RecipeDraft>(emptyDraft);
  const [query, setQuery] = useState('');
  const [meat, setMeat] = useState('Any');
  const [category, setCategory] = useState('Any');
  const [area, setArea] = useState('Any');
  const [hits, setHits] = useState<MealSearchHit[]>([]);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [macroNote, setMacroNote] = useState('Estimating macros…');

  function saveDraft(payload: RecipeDraft, fillMacros: boolean) {
    const title = payload.title.trim();
    const ingredients = payload.ingredients.filter((line) => line.name.trim());
    if (!title || ingredients.length === 0) {
      return;
    }
    const ready = { ...payload, title, ingredients };
    const afterMacros = fillMacros ? ensureRecipeMacros(ready) : Promise.resolve(ready);
    afterMacros.then((withMacros) => {
      dispatch(createRecipe(withMacros))
        .unwrap()
        .then((recipe) => router.replace(`/recipe/${recipe.id}`))
        .catch(() => {
          dispatch(addRecipeLocal(withMacros));
          router.back();
        });
    });
  }

  useEffect(() => {
    if (step !== 'search') {
      return;
    }
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setBusy(false);
      setStatus('');
      return;
    }
    let cancelled = false;
    setBusy(true);
    setStatus('');
    const timer = setTimeout(() => {
      searchRecipes(q)
        .then((items) => {
          if (cancelled) {
            return;
          }
          setHits(items);
          setStatus(items.length === 0 ? 'No recipes matched that search.' : '');
        })
        .catch(() => {
          if (!cancelled) {
            setHits([]);
            setStatus('Could not search right now. Try again.');
          }
        })
        .finally(() => {
          if (!cancelled) {
            setBusy(false);
          }
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [step, query]);

  const filtered = useMemo(
    () => filterCatalog(hits, { query: '', meat, category, area }),
    [hits, meat, category, area],
  );
  const facets = useMemo(() => catalogFacets(hits), [hits]);
  const filterSummary = [meat !== 'Any' ? meat : '', category !== 'Any' ? category : '', area !== 'Any' ? area : '']
    .filter(Boolean)
    .join(' · ');

  useEffect(() => {
    setShown(PAGE_SIZE);
  }, [query, meat, category, area]);

  useEffect(() => {
    if (step !== 'preview') {
      return;
    }
    let cancelled = false;
    setMacroNote('Estimating macros…');
    estimateRecipeMacros(draft)
      .then((macros) => {
        if (cancelled) {
          return;
        }
        const method = cookingAdjustment(draft.notes, draft.ingredients);
        const formatted = formatMacros(macros);
        setMacroNote(
          formatted && !macrosAreBlank(macros)
            ? `Per serving (estimate): ${formatted}. ${method.note}`
            : `Could not estimate macros. ${method.note}`,
        );
      })
      .catch(() => {
        if (!cancelled) {
          setMacroNote('Could not estimate macros right now. You can still add the recipe.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [step, draft]);

  async function openPreview(id: string) {
    setBusy(true);
    setStatus('');
    try {
      const found = await lookupOnlineRecipe(id);
      setDraft(found);
      setStep('preview');
    } catch {
      setStatus('Could not load that recipe.');
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Step, string> = {
    choose: 'New recipe',
    type: 'New recipe',
    search: 'Find a recipe',
    preview: 'Add this recipe',
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: titles[step] }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Container>
          {step === 'choose' ? (
            <>
              <Text style={styles.lede}>
                Search online (TheMealDB and, if configured, Spoonacular), or type a recipe you
                already know.
              </Text>
              <Button title="Search online" onPress={() => setStep('search')} />
              <View style={styles.gap} />
              <Button
                title="Type it yourself"
                onPress={() => {
                  setDraft(emptyDraft);
                  setStep('type');
                }}
              />
            </>
          ) : null}

          {step === 'type' ? (
            <>
              <Pressable onPress={() => setStep('choose')}>
                <Text style={styles.back}>← Search or type</Text>
              </Pressable>
              <Text style={styles.lede}>
                Save it here so Shop and the pantry can use it when you cook.
              </Text>
              <RecipeForm
                draft={draft}
                onChange={setDraft}
                onSubmit={() => saveDraft(draft, true)}
                submitLabel="Save recipe"
              />
            </>
          ) : null}

          {step === 'search' ? (
            <>
              <Pressable onPress={() => setStep('choose')}>
                <Text style={styles.back}>← Search or type</Text>
              </Pressable>
              <View style={styles.headerRow}>
                <Text style={styles.listHeading}>Online recipes</Text>
                <Pressable
                  onPress={() => setFiltersOpen((open) => !open)}
                  style={styles.menuButton}
                  accessibilityRole="button"
                  accessibilityLabel="Filter recipes"
                >
                  <Text style={styles.menuIcon}>☰</Text>
                  <Text style={styles.menuLabel}>Filter</Text>
                </Pressable>
              </View>
              <Text style={styles.lede}>
                Type a dish or ingredient to search TheMealDB
                {hasSpoonacularKey() ? ' and Spoonacular' : ''}. Tap Filter to narrow this page of
                results. We estimate calories when you preview.
                {hasSpoonacularKey()
                  ? ''
                  : ' Spoonacular is not configured yet, so this search is TheMealDB only.'}
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Search by name"
                value={query}
                onChangeText={setQuery}
              />
              {filtersOpen ? (
                <View style={styles.menu}>
                  <View style={styles.filterPanel}>
                    <Text style={styles.filterLabel}>Meat</Text>
                    <ChipPicker value={meat} options={[...MEAT_FILTERS]} onChange={setMeat} />
                    <Text style={styles.filterLabel}>Kind</Text>
                    <ChipPicker
                      value={category}
                      options={['Any', ...facets.categories]}
                      onChange={setCategory}
                    />
                    <Text style={styles.filterLabel}>Cuisine</Text>
                    <ChipPicker
                      value={area}
                      options={['Any', ...facets.areas]}
                      onChange={setArea}
                    />
                  </View>
                </View>
              ) : filterSummary ? (
                <Text style={styles.filterSummary}>Filters: {filterSummary}</Text>
              ) : null}
              {query.trim().length < 2 ? (
                <Text style={styles.status}>Type at least two letters to search.</Text>
              ) : busy ? (
                <Text style={styles.status}>Searching…</Text>
              ) : null}
              {status ? <Text style={styles.status}>{status}</Text> : null}
              {hits.length > 0 ? (
                <Text style={styles.count}>
                  {filtered.length} of {hits.length} matches
                </Text>
              ) : null}
              {filtered.slice(0, shown).map((hit) => (
                <View key={hit.id} style={styles.hit}>
                  <Text style={styles.hitTitle}>{hit.title}</Text>
                  <Text style={styles.hitMeta}>
                    {[hit.source, hit.area, hit.category].filter(Boolean).join(' · ')}
                  </Text>
                  <Button
                    title="Preview"
                    onPress={() => openPreview(hit.id)}
                    disabled={busy}
                    style={styles.hitButton}
                  />
                </View>
              ))}
              {shown < filtered.length ? (
                <Button
                  title={`Show more (${filtered.length - shown} left)`}
                  onPress={() => setShown((n) => n + PAGE_SIZE)}
                  style={styles.more}
                />
              ) : null}
              {status && hits.length === 0 && query.trim().length >= 2 && !busy ? (
                <Button
                  title="Try again"
                  onPress={() => {
                    const q = query.trim();
                    setStatus('');
                    setBusy(true);
                    searchRecipes(q)
                      .then((items) => {
                        setHits(items);
                        setStatus(items.length === 0 ? 'No recipes matched that search.' : '');
                      })
                      .catch(() => {
                        setHits([]);
                        setStatus('Could not search right now. Try again.');
                      })
                      .finally(() => setBusy(false));
                  }}
                />
              ) : null}
            </>
          ) : null}

          {step === 'preview' ? (
            <>
              <Pressable onPress={() => setStep('search')}>
                <Text style={styles.back}>← Back to results</Text>
              </Pressable>
              <Text style={styles.heading}>{draft.title}</Text>
              <Text style={styles.meta}>
                Servings start at {draft.servings} because this catalog does not list a count. You
                can change that after you save.
              </Text>
              <Text style={styles.macroNote}>{macroNote}</Text>
              <Text style={styles.subheading}>Ingredients</Text>
              {draft.ingredients.map((line, index) => (
                <Text key={`${line.name}-${index}`} style={styles.line}>
                  {line.quantity} {line.unit} {line.name}
                </Text>
              ))}
              {draft.notes ? (
                <>
                  <Text style={styles.subheading}>Steps</Text>
                  <Text style={styles.notes}>{draft.notes}</Text>
                </>
              ) : null}
              <Button
                title="Add this recipe"
                onPress={() => saveDraft(draft, true)}
                style={styles.save}
              />
            </>
          ) : null}
        </Container>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: 'white',
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  listHeading: {
    flex: 1,
    fontSize: 22,
    fontWeight: '700',
    marginRight: 12,
  },
  menuButton: {
    alignItems: 'center',
    borderColor: '#d1d5db',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  menuIcon: {
    fontSize: 20,
    lineHeight: 22,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  menu: {
    backgroundColor: '#f9fafb',
    borderColor: '#e5e7eb',
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  filterPanel: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  lede: {
    color: '#4b5563',
    fontSize: 15,
    marginBottom: 16,
  },
  back: {
    color: '#2f6b4f',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },
  gap: {
    height: 10,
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
  filterLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
    marginTop: 4,
  },
  filterSummary: {
    color: '#2f6b4f',
    fontSize: 14,
    marginBottom: 8,
  },
  status: {
    color: '#4b5563',
    fontSize: 14,
    marginTop: 12,
  },
  count: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  more: {
    marginHorizontal: 0,
    marginTop: 16,
  },
  hit: {
    borderColor: '#e5e7eb',
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  hitTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  hitMeta: {
    color: '#6b7280',
    fontSize: 14,
    marginTop: 4,
  },
  hitButton: {
    marginHorizontal: 0,
    marginTop: 10,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 6,
  },
  macroNote: {
    color: '#374151',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  meta: {
    color: '#6b7280',
    fontSize: 14,
    marginBottom: 12,
  },
  subheading: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 8,
  },
  line: {
    fontSize: 15,
    lineHeight: 22,
  },
  notes: {
    color: '#374151',
    fontSize: 15,
    lineHeight: 22,
  },
  save: {
    marginHorizontal: 0,
    marginTop: 20,
  },
});
