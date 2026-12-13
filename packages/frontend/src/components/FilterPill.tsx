import '../styles/components/FilterPill.css';
import { Link } from 'react-router-dom';
import { usePreferencesStore } from '../store/usePreferencesStore';
import { summarizePreferences } from '../utils/preferences';

/** Shows which food preferences filter the suggestions; links to settings. */
export default function FilterPill() {
  const options = usePreferencesStore((s) => s.options);
  const prefs = usePreferencesStore((s) => s.prefs);
  if (!options?.enabled || !prefs) return null;

  const summary = summarizePreferences(prefs, options);

  return (
    <div className='filter-pill-row'>
      <Link to='/home/preferences' className='filter-pill'>
        {summary ? (
          <>
            Filtered for
            {summary.diet && (
              <>
                {' '}
                <b>{summary.diet}</b>
              </>
            )}
            {summary.diet && summary.avoid && ' ·'}
            {summary.avoid && ` ${summary.avoid}`}{' '}
            <span className='filter-pill-edit'>Edit</span>
          </>
        ) : (
          <>Set your food preferences →</>
        )}
      </Link>
    </div>
  );
}
