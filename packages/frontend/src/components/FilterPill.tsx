import '../styles/components/FilterPill.css';
import { Link } from 'react-router-dom';
import { usePreferencesStore } from '../store/usePreferencesStore';
import { summarizePreferences } from '../utils/preferences';

/** Quiet status line: which food preferences shape the suggestions. */
export default function FilterPill() {
  const options = usePreferencesStore((s) => s.options);
  const prefs = usePreferencesStore((s) => s.prefs);
  if (!options || !prefs) return null;

  const summary = summarizePreferences(prefs, options);

  return (
    <div className='filter-pill-row'>
      <Link to='/home/preferences' className='filter-pill'>
        {summary ? (
          <>
            Following
            {summary.diet && (
              <>
                {' '}
                <b>{summary.diet}</b>
              </>
            )}
            {summary.diet && summary.avoid && ' ·'}
            {summary.avoid && ` ${summary.avoid}`}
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
