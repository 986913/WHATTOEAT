import type { DietType, PreferenceOptions } from '../../api/preferences';
import './PreferencePickers.css';

export default function DietPicker({
  options,
  value,
  onChange,
  layout,
}: {
  options: PreferenceOptions['dietTypes'];
  value: DietType;
  onChange: (v: DietType) => void;
  layout: 'tiles' | 'segmented';
}) {
  if (layout === 'segmented') {
    return (
      <div className='pref-seg' role='radiogroup' aria-label='Diet'>
        {options.map((d) => (
          <button
            key={d.value}
            type='button'
            role='radio'
            aria-checked={value === d.value}
            className={`pref-seg-item${value === d.value ? ' sel' : ''}`}
            onClick={() => onChange(d.value)}
          >
            {d.value === 'none' ? d.label : `${d.emoji} ${d.label}`}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className='pref-tiles' role='radiogroup' aria-label='Diet'>
      {options.map((d) => (
        <button
          key={d.value}
          type='button'
          role='radio'
          aria-checked={value === d.value}
          className={`pref-tile${value === d.value ? ' sel' : ''}`}
          onClick={() => onChange(d.value)}
        >
          <span className='pref-tile-em'>{d.emoji}</span>
          <span>
            <b>{d.label}</b>
            <small>{d.caption}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
