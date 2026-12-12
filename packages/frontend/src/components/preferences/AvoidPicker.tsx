import { useMemo, useState } from 'react';
import type { FoodTag, PreferenceOptions } from '../../api/preferences';
import './PreferencePickers.css';

type Ing = { id: number; name: string };

export default function AvoidPicker({
  tagOptions,
  avoidTags,
  onTagsChange,
  ingredientOptions,
  avoidIngredients,
  onIngredientsChange,
}: {
  tagOptions: PreferenceOptions['tags'];
  avoidTags: FoodTag[];
  onTagsChange: (tags: FoodTag[]) => void;
  ingredientOptions: Ing[];
  avoidIngredients: Ing[];
  onIngredientsChange: (items: Ing[]) => void;
}) {
  const [search, setSearch] = useState('');

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const picked = new Set(avoidIngredients.map((i) => i.id));
    return ingredientOptions
      .filter((i) => !picked.has(i.id) && i.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [search, ingredientOptions, avoidIngredients]);

  const toggleTag = (t: FoodTag) =>
    onTagsChange(
      avoidTags.includes(t) ? avoidTags.filter((x) => x !== t) : [...avoidTags, t],
    );

  return (
    <div className='pref-avoid'>
      <div className='pref-label'>Common</div>
      <div className='pref-chips'>
        {tagOptions.map((t) => {
          const sel = avoidTags.includes(t.value);
          return (
            <button
              key={t.value}
              type='button'
              aria-pressed={sel}
              className={`pref-chip${sel ? ' sel' : ''}`}
              onClick={() => toggleTag(t.value)}
            >
              {t.emoji} {t.label}
              {sel ? ' ✓' : ''}
            </button>
          );
        })}
      </div>

      <div className='pref-label'>Specific ingredients</div>
      <input
        className='pref-search'
        placeholder='🔍 Search ingredients… e.g. coriander'
        aria-label='Search ingredients'
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {matches.length > 0 && (
        <div className='pref-results'>
          {matches.map((i) => (
            <button
              key={i.id}
              type='button'
              className='pref-result'
              onClick={() => {
                onIngredientsChange([...avoidIngredients, i]);
                setSearch('');
              }}
            >
              {i.name}
            </button>
          ))}
        </div>
      )}
      {search.trim() !== '' && matches.length === 0 && (
        <div className='pref-noresult'>No matching ingredients</div>
      )}
      {avoidIngredients.length > 0 && (
        <div className='pref-chips'>
          {avoidIngredients.map((i) => (
            <button
              key={i.id}
              type='button'
              aria-label={`Remove ${i.name}`}
              className='pref-chip sel'
              onClick={() =>
                onIngredientsChange(avoidIngredients.filter((x) => x.id !== i.id))
              }
            >
              {i.name} ✕
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
