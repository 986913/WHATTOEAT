import type { FoodTag, PreferenceOptions } from '../../api/preferences';
import './PreferencePickers.css';

export default function AvoidPicker({
  tagOptions,
  avoidTags,
  onTagsChange,
}: {
  tagOptions: PreferenceOptions['tags'];
  avoidTags: FoodTag[];
  onTagsChange: (tags: FoodTag[]) => void;
}) {
  const toggleTag = (t: FoodTag) =>
    onTagsChange(
      avoidTags.includes(t) ? avoidTags.filter((x) => x !== t) : [...avoidTags, t],
    );

  return (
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
  );
}
