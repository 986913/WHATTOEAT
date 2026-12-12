import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import axios from '../../utils/axios';
import {
  previewCount,
  savePreferences,
  type PreferencesDraft,
  type PreviewCount,
} from '../../api/preferences';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';
import { needsOnboarding } from '../../utils/preferences';
import DietPicker from '../../components/preferences/DietPicker';
import AvoidPicker from '../../components/preferences/AvoidPicker';
import '../../styles/pages/onboarding.css';

type Ing = { id: number; name: string };

const DEFAULTS: PreferencesDraft = {
  dietType: 'none',
  avoidTags: [],
  avoidIngredientIds: [],
};

const TYPE_NAMES: Record<1 | 2 | 3, string> = {
  1: 'breakfast',
  2: 'lunch',
  3: 'dinner',
};

export default function Onboarding() {
  const navigate = useNavigate();
  const token = localStorage.getItem('access_token');
  const { options, prefs, loaded, load, setPrefs } = usePreferencesStore();
  const currentUser = useCurrentUserStore((s) => s.currentUser);
  const setCurrentUser = useCurrentUserStore((s) => s.setCurrentUser);

  const [step, setStep] = useState<1 | 2>(1);
  const [dietType, setDietType] = useState<PreferencesDraft['dietType']>('none');
  const [avoidTags, setAvoidTags] = useState<PreferencesDraft['avoidTags']>([]);
  const [avoidIngredients, setAvoidIngredients] = useState<Ing[]>([]);
  const [ingredientOptions, setIngredientOptions] = useState<Ing[]>([]);
  const [count, setCount] = useState<PreviewCount | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const requestId = useRef(0);
  // Set once we save, so the "already onboarded" guard doesn't race our own navigate
  const finished = useRef(false);

  // Load preferences if needed
  useEffect(() => {
    if (!token || loaded) return;
    load().catch((e) => {
      console.warn('Failed to load preferences', e);
      setLoadFailed(true);
    });
  }, [token, loaded, load]);

  // Greeting needs the username; this page sits outside DefaultLayout
  useEffect(() => {
    if (!token || currentUser) return;
    axios
      .get('/auth/me')
      .then((res) => setCurrentUser(res.data))
      .catch(() => undefined);
  }, [token, currentUser, setCurrentUser]);

  // Ingredient search options
  useEffect(() => {
    if (!token) return;
    axios
      .get('/ingredients')
      .then((res) =>
        setIngredientOptions(
          (res.data as Ing[]).map((i) => ({ id: i.id, name: i.name })),
        ),
      )
      .catch(() => undefined);
  }, [token]);

  const draft: PreferencesDraft = useMemo(
    () => ({
      dietType,
      avoidTags,
      avoidIngredientIds: avoidIngredients.map((i) => i.id),
    }),
    [dietType, avoidTags, avoidIngredients],
  );

  // Debounced live count, stale responses ignored
  useEffect(() => {
    if (step !== 2) return;
    const id = ++requestId.current;
    const timer = setTimeout(() => {
      previewCount(draft).then(
        (r) => {
          if (id === requestId.current) setCount(r);
        },
        () => {
          if (id === requestId.current) setCount(null);
        },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [step, draft]);

  if (!token) return <Navigate to='/signin' replace />;
  if (finished.current) return null;
  if (loaded && options && prefs && !needsOnboarding(options, prefs)) {
    return <Navigate to='/home/today' replace />;
  }
  if (!loaded || !options || !prefs) {
    return (
      <div className='ob-page'>
        <div className='ob-loading'>
          {loadFailed ? "Couldn't load preferences." : 'Loading…'}
        </div>
      </div>
    );
  }

  const finish = async (d: PreferencesDraft) => {
    setSaving(true);
    setError(false);
    try {
      const { preferences, sync } = await savePreferences(d, true);
      finished.current = true;
      setPrefs(preferences);
      navigate('/home/today', {
        replace: true,
        state: { syncCount: sync.replacedPlans + sync.removedPlans },
      });
    } catch {
      setError(true);
      setSaving(false);
    }
  };

  const emptyTypes = count
    ? ([1, 2, 3] as const).filter((t) => count.byType[t] === 0)
    : [];

  return (
    <div className='ob-page'>
      <div className='ob-hello'>
        <span className='ob-logo'>🎲 MealDice</span>
      </div>
      <div className='ob-card'>
        <div className='ob-progress'>
          <span className='on' />
          <span className={step === 2 ? 'on' : ''} />
        </div>
        <div className='ob-step'>Step {step} of 2</div>

        {step === 1 ? (
          <>
            <div className='ob-h'>
              Hi {currentUser?.username ?? 'there'} 👋 How do you eat?
            </div>
            <div className='ob-sub'>
              We'll only suggest meals that fit. You can change this anytime in
              Preferences.
            </div>
            <DietPicker
              layout='tiles'
              options={options.dietTypes}
              value={dietType}
              onChange={setDietType}
            />
          </>
        ) : (
          <>
            <div className='ob-h'>Anything you avoid?</div>
            <div className='ob-sub'>
              Allergies, religion, or just “not for me”. Pick any.
            </div>
            <AvoidPicker
              tagOptions={options.tags}
              avoidTags={avoidTags}
              onTagsChange={setAvoidTags}
              ingredientOptions={ingredientOptions}
              avoidIngredients={avoidIngredients}
              onIngredientsChange={setAvoidIngredients}
            />
            {count && (
              <div className='ob-match'>
                ✓ {count.total} meals match your preferences
              </div>
            )}
            {emptyTypes.map((t) => (
              <div key={t} className='ob-warn'>
                No {TYPE_NAMES[t]} meals match — you can add your own dishes
                later.
              </div>
            ))}
          </>
        )}

        {error && (
          <div className='ob-error' role='alert'>
            Couldn't save your preferences. Please try again.
          </div>
        )}

        <div className='ob-foot'>
          {step === 1 ? (
            <>
              <button
                type='button'
                className='ob-skip'
                disabled={saving}
                onClick={() => finish(DEFAULTS)}
              >
                Skip for now
              </button>
              <button
                type='button'
                className='ob-btn'
                disabled={saving}
                onClick={() => setStep(2)}
              >
                Next →
              </button>
            </>
          ) : (
            <>
              <button
                type='button'
                className='ob-btn-ghost'
                disabled={saving}
                onClick={() => setStep(1)}
              >
                ← Back
              </button>
              <button
                type='button'
                className='ob-btn'
                disabled={saving}
                onClick={() => finish(draft)}
              >
                Start planning 🎲
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
