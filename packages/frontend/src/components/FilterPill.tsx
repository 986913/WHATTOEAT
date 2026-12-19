import '../styles/components/FilterPill.css';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePreferencesStore } from '../store/usePreferencesStore';
import { summarizePreferences } from '../utils/preferences';

/** Quiet status line: which food preferences shape the suggestions. */
export default function FilterPill() {
  const options = usePreferencesStore((s) => s.options);
  const prefs = usePreferencesStore((s) => s.prefs);
  if (!options || !prefs) return null;

  const summary = summarizePreferences(prefs, options);
  const parts: ReactNode[] = summary
    ? [
        summary.diet && <b>{summary.diet}</b>,
        summary.avoid,
        summary.love,
        summary.never,
      ].filter(Boolean)
    : [];

  return (
    <div className='filter-pill-row'>
      <Link to='/home/preferences' className='filter-pill'>
        {summary ? (
          <>
            Following
            {parts.map((part, i) => (
              <Fragment key={i}>
                {i === 0 ? ' ' : ' · '}
                {part}
              </Fragment>
            ))}
            {' · '}
            <span className='filter-pill-edit'>Edit</span>
          </>
        ) : (
          <>Set your food preferences →</>
        )}
      </Link>
    </div>
  );
}
