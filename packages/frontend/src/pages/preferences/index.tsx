import { useEffect, useRef, useState } from 'react';
import axios from '../../utils/axios';
import {
  fetchMine,
  savePreferences,
  unhideMeal,
  type DietType,
  type FoodTag,
  type PreferencesDraft,
  type PreferencesView,
} from '../../api/preferences';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { createSerialSaver } from '../../utils/preferences';
import { useToast } from '../../hooks/useToast';
import AppToast from '../../components/AppToast';
import PageHeader from '../../components/PageHeader';
import DietPicker from '../../components/preferences/DietPicker';
import AvoidPicker from '../../components/preferences/AvoidPicker';
import '../../styles/pages/preferences.css';

type Ing = { id: number; name: string };
type Draft = {
  dietType: DietType;
  avoidTags: FoodTag[];
  avoidIngredients: Ing[];
};

const SAVE_ERROR = "Couldn't save your preferences. Please try again.";

const fromPrefs = (p: PreferencesView): Draft => ({
  dietType: p.dietType,
  avoidTags: p.avoidTags,
  avoidIngredients: p.avoidIngredients,
});

export default function Preferences() {
  const { options, prefs, loaded, load, setPrefs } = usePreferencesStore();
  const { toast, success, error } = useToast();

  // Initialised once from the store when prefs first become available.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);
  const [ingredientOptions, setIngredientOptions] = useState<Ing[]>([]);
  const [unhiding, setUnhiding] = useState<number[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (loaded) return;
    load().catch(() => setLoadFailed(true));
  }, [loaded, load]);

  useEffect(() => {
    if (draft === null && prefs) setDraft(fromPrefs(prefs));
  }, [draft, prefs]);

  useEffect(() => {
    axios
      .get('/ingredients')
      .then((res) =>
        setIngredientOptions(
          (res.data as Ing[]).map((i) => ({ id: i.id, name: i.name })),
        ),
      )
      .catch(() => undefined);
  }, []);

  // Handlers change identity every render; the saver is created once and
  // reaches the latest ones through this ref.
  const handlers = useRef({
    onResult: (
      _r: Awaited<ReturnType<typeof savePreferences>>,
      _pending: boolean,
    ) => {},
    onError: () => {},
  });
  handlers.current = {
    onResult: (res, pending) => {
      // Every success is a committed server state, applied in click order
      setPrefs(res.preferences);
      if (!pending) setSaved(true);
      const n = res.sync.replacedPlans + res.sync.removedPlans;
      if (n > 0) {
        success(`Updated ${n} meals in your saved plans to match your preferences.`);
      }
    },
    onError: () => {
      setSaved(false);
      error(SAVE_ERROR);
      // Show what the server actually has (not a pre-burst snapshot)
      const show = (p: PreferencesView | null) => {
        if (!p) return;
        setPrefs(p);
        // A newer change started meanwhile: its own result decides
        if (saver.isIdle()) setDraft(fromPrefs(p));
      };
      fetchMine().then(show, (e) => {
        console.warn('Failed to reload preferences', e);
        show(usePreferencesStore.getState().prefs);
      });
    },
  };
  const saver = useRef(
    createSerialSaver(
      (d: PreferencesDraft) => savePreferences(d),
      (r, pending) => handlers.current.onResult(r, pending),
      () => handlers.current.onError(),
    ),
  ).current;

  const change = (patch: Partial<Draft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setSaved(false);
    saver({
      dietType: next.dietType,
      avoidTags: next.avoidTags,
      avoidIngredientIds: next.avoidIngredients.map((i) => i.id),
    });
  };

  const showAgain = async (id: number) => {
    setUnhiding((s) => [...s, id]);
    try {
      const res = await unhideMeal(id);
      setPrefs(res.preferences);
    } catch {
      error(SAVE_ERROR);
    } finally {
      setUnhiding((s) => s.filter((x) => x !== id));
    }
  };

  if (!loaded || !options || !prefs || !draft) {
    return (
      <div className='pref-page'>
        <div className='pref-sub'>
          {loadFailed ? "Couldn't load preferences." : 'Loading…'}
        </div>
      </div>
    );
  }

  if (!options.enabled) {
    return (
      <div className='pref-page'>
        <PageHeader title='My Preferences' />
        <div className='pref-sub'>Food preferences are not available yet.</div>
      </div>
    );
  }

  return (
    <div className='pref-page'>
      <PageHeader title='My Preferences' />
      <div className='pref-sub'>
        Every suggestion — random, shuffle and AI — follows these.{' '}
        {saved && <span className='pref-saved'>✓ Saved</span>}
      </div>

      <section className='pref-sec'>
        <h4>Diet</h4>
        <p>Pick the one that fits you best.</p>
        <DietPicker
          layout='segmented'
          options={options.dietTypes}
          value={draft.dietType}
          onChange={(dietType) => change({ dietType })}
        />
      </section>

      <section className='pref-sec'>
        <h4>Avoid</h4>
        <p>Allergies, religion, or just “not for me”.</p>
        <AvoidPicker
          tagOptions={options.tags}
          avoidTags={draft.avoidTags}
          onTagsChange={(avoidTags) => change({ avoidTags })}
          ingredientOptions={ingredientOptions}
          avoidIngredients={draft.avoidIngredients}
          onIngredientsChange={(avoidIngredients) =>
            change({ avoidIngredients })
          }
        />
      </section>

      <section className='pref-sec'>
        <h4>Hidden meals ({prefs.hiddenMeals.length})</h4>
        <p>Meals you marked “not for me”. We won't suggest them.</p>
        {prefs.hiddenMeals.length === 0 ? (
          <div className='pref-empty'>No hidden meals.</div>
        ) : (
          prefs.hiddenMeals.map((m) => (
            <div key={m.id} className='pref-hidden'>
              <img className='pref-hidden-th' src={m.imageUrl} alt='' />
              <span>{m.name}</span>
              <button
                type='button'
                className='pref-hidden-undo'
                disabled={unhiding.includes(m.id)}
                onClick={() => showAgain(m.id)}
              >
                Show again
              </button>
            </div>
          ))
        )}
      </section>

      <AppToast {...toast} />
    </div>
  );
}
