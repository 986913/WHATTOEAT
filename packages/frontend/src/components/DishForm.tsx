import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import '../styles/components/DishForm.css';
import type { Cuisine } from '../api/preferences';
import Button from './ui/Button';

export type MealTypeName = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type Ingredient = { id: number; name: string };
export type DishDraft = {
  name: string;
  types: MealTypeName[];
  ingredients: Ingredient[];
  imageUrl: string;
  videoUrl: string;
  /** null = not set */
  cuisine: Cuisine | null;
  /** can be batch-cooked on Sunday (admin only) */
  mealPrep: boolean;
};

export const EMPTY_DISH: DishDraft = {
  name: '',
  types: [],
  ingredients: [],
  imageUrl: '',
  videoUrl: '',
  cuisine: null,
  mealPrep: false,
};

const TYPES: { value: MealTypeName; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
];

const MAX_SUGGESTIONS = 6;

const same = (a: DishDraft, b: DishDraft) =>
  a.name === b.name &&
  a.imageUrl === b.imageUrl &&
  a.videoUrl === b.videoUrl &&
  a.cuisine === b.cuisine &&
  a.mealPrep === b.mealPrep &&
  [...a.types].sort().join() === [...b.types].sort().join() &&
  a.ingredients
    .map((i) => i.id)
    .sort((x, y) => x - y)
    .join() ===
    b.ingredients
      .map((i) => i.id)
      .sort((x, y) => x - y)
      .join();

interface DishFormProps {
  initial: DishDraft;
  /** from GET /ingredients */
  options: Ingredient[];
  /** the cuisines to choose from ("Not set" is always offered first) */
  cuisineOptions: { value: Cuisine; label: string }[];
  /** POST /ingredients */
  createIngredient: (name: string) => Promise<Ingredient>;
  /** 'Add dish' | 'Save changes' */
  submitLabel: string;
  /** edit mode: disabled until changed */
  requireChange?: boolean;
  /** throw to keep the form as typed (the caller reports the error) */
  onSubmit: (d: DishDraft) => Promise<void>;
  /** e.g. Delete dish in edit mode */
  footer?: ReactNode;
  autoFocus?: boolean;
  /** add mode: photo and video links are shown up front and required */
  requireLinks?: boolean;
  /** show the "Meal prep friendly" checkbox (admin only) */
  showMealPrep?: boolean;
}

/** Name → when → ingredients, with photo and video links folded away. */
export default function DishForm({
  initial,
  options,
  cuisineOptions,
  createIngredient,
  submitLabel,
  requireChange,
  onSubmit,
  footer,
  autoFocus,
  requireLinks,
  showMealPrep,
}: DishFormProps) {
  const [draft, setDraft] = useState<DishDraft>(initial);
  const [query, setQuery] = useState('');
  const [showLinks, setShowLinks] = useState(
    Boolean(initial.imageUrl || initial.videoUrl),
  );
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Focus the name when asked, even if that is after mount (e.g. once the
  // page knows it has no dishes) — but never pull focus from another field.
  useEffect(() => {
    const free =
      !document.activeElement || document.activeElement === document.body;
    if (autoFocus && free) nameRef.current?.focus();
  }, [autoFocus]);

  const set = (patch: Partial<DishDraft>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const toggleType = (t: MealTypeName) =>
    set({
      types: draft.types.includes(t)
        ? draft.types.filter((x) => x !== t)
        : [...draft.types, t],
    });

  const addIngredient = (ing: Ingredient) => {
    setDraft((d) =>
      d.ingredients.some((i) => i.id === ing.id)
        ? d
        : { ...d, ingredients: [...d.ingredients, ing] },
    );
    setQuery('');
  };

  const q = query.trim().toLowerCase();
  const chosen = new Set(draft.ingredients.map((i) => i.id));
  const suggestions = q
    ? options
        .filter((o) => !chosen.has(o.id) && o.name.toLowerCase().includes(q))
        .slice(0, MAX_SUGGESTIONS)
    : [];

  const onIngredientKey = async (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter that confirms an IME candidate (Chinese, Japanese…) is not a submit
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const name = query.trim();
    if (!name) return;
    const existing = options.find(
      (o) => o.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      addIngredient(existing);
      return;
    }
    addIngredient(await createIngredient(name));
  };

  const valid =
    draft.name.trim() !== '' &&
    draft.types.length > 0 &&
    draft.ingredients.length > 0 &&
    (!requireLinks ||
      (draft.imageUrl.trim() !== '' && draft.videoUrl.trim() !== ''));
  const canSubmit = valid && !busy && !(requireChange && same(draft, initial));

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      await onSubmit({
        ...draft,
        name: draft.name.trim(),
        imageUrl: draft.imageUrl.trim(),
        videoUrl: draft.videoUrl.trim(),
      });
      if (!requireChange) {
        setDraft(EMPTY_DISH);
        setShowLinks(false);
      }
    } catch {
      // the caller has already told the user; keep what they typed
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className='dish-form' onSubmit={submit}>
      <label className='df-field'>
        <span className='df-label'>Name</span>
        <input
          className='df-input'
          aria-label='Dish name'
          ref={nameRef}
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>

      <div className='df-field'>
        <span className='df-label'>When</span>
        <div className='df-chips'>
          {TYPES.map((t) => (
            <button
              key={t.value}
              type='button'
              className='df-chip'
              aria-pressed={draft.types.includes(t.value)}
              onClick={() => toggleType(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <label className='df-field'>
        <span className='df-label'>Cuisine</span>
        <select
          className='df-input'
          aria-label='Cuisine'
          value={draft.cuisine ?? ''}
          onChange={(e) =>
            set({ cuisine: (e.target.value || null) as Cuisine | null })
          }
        >
          <option value=''>Not set</option>
          {cuisineOptions.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>

      {showMealPrep && (
        <label className='df-check'>
          <input
            type='checkbox'
            checked={draft.mealPrep}
            onChange={(e) => set({ mealPrep: e.target.checked })}
          />
          Meal prep friendly
        </label>
      )}

      <div className='df-field'>
        <span className='df-label'>Ingredients</span>
        <div className='df-ingredients'>
          {draft.ingredients.map((i) => (
            <span key={i.id} className='df-ing'>
              {i.name}
              <button
                type='button'
                className='df-ing-remove'
                aria-label={`Remove ${i.name}`}
                onClick={() =>
                  set({
                    ingredients: draft.ingredients.filter((x) => x.id !== i.id),
                  })
                }
              >
                ×
              </button>
            </span>
          ))}
          <div className='df-ing-input'>
            <input
              className='df-input'
              aria-label='Add an ingredient'
              placeholder='Type and press Enter'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => void onIngredientKey(e)}
            />
            {suggestions.length > 0 && (
              <ul className='df-suggest' role='listbox'>
                {suggestions.map((s) => (
                  <li
                    key={s.id}
                    role='option'
                    aria-selected='false'
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addIngredient(s)}
                  >
                    {s.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {showLinks || requireLinks ? (
        <div className='df-links'>
          <label className='df-field'>
            <span className='df-label'>Photo link</span>
            <input
              className='df-input'
              aria-label='Photo link'
              placeholder='https://…'
              value={draft.imageUrl}
              onChange={(e) => set({ imageUrl: e.target.value })}
            />
          </label>
          <label className='df-field'>
            <span className='df-label'>Video link</span>
            <input
              className='df-input'
              aria-label='Video link'
              placeholder='https://…'
              value={draft.videoUrl}
              onChange={(e) => set({ videoUrl: e.target.value })}
            />
          </label>
        </div>
      ) : (
        <button
          type='button'
          className='df-more'
          onClick={() => setShowLinks(true)}
        >
          + Photo or video link
        </button>
      )}

      <div className='df-actions'>
        {footer}
        <Button
          variant='primary'
          type='submit'
          disabled={!canSubmit}
          busy={busy}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
