import '../../styles/components/meal.css';
import type { MealCardPlan } from '../../types/plan';
import DishPhoto from './DishPhoto';

interface MealTileProps {
  plan: MealCardPlan;
  /** row = compact phone week list: thumbnail beside label and name */
  size: 'grid' | 'large' | 'row';
  /** meal type shown inside a row tile ("Lunch") */
  label?: string;
  /** past day — quietest layer, read-only */
  dimmed?: boolean;
  /** changed since the last save */
  dirty?: boolean;
  /** a shuffle is in flight */
  busy?: boolean;
  onOpen?: () => void;
  /** hover/focus-only control (hidden on touch devices) */
  onShuffle?: () => void;
}

export default function MealTile({
  plan,
  size,
  label,
  dimmed,
  dirty,
  busy,
  onOpen,
  onShuffle,
}: MealTileProps) {
  const cls = [
    'tile',
    `tile--${size}`,
    dimmed && 'is-dimmed',
    busy && 'is-busy',
  ]
    .filter(Boolean)
    .join(' ');
  const row = size === 'row';

  if (plan.isSkeleton) {
    return (
      <div className={cls} aria-busy='true'>
        <div className='tile-open'>
          <div className='tile-photo tile-photo--blank' />
          {row && label && (
            <span className='tile-text'>
              <span className='tile-label'>{label}</span>
            </span>
          )}
        </div>
      </div>
    );
  }

  // skipped / pending prep slots read as empty tiles with their own text
  const prepOpen = plan.prep === 'skipped' || plan.prep === 'pending';
  const empty = prepOpen || (plan.mealId === null && !plan.isAiSuggestion);
  const emptyText =
    plan.prep === 'skipped'
      ? '—'
      : plan.prep === 'pending'
        ? '🍱 Pick your prep dish'
        : plan.noMatch
          ? 'No dish fits your preferences'
          : 'Not planned';
  // Dishes the user added: "Yours" (on the label line in a labelled row)
  const own =
    !empty && !plan.isSkeleton && !plan.isAiSuggestion && !!plan.isOwnMeal;
  const ownOnLabel = own && row && !!label;
  const caption = plan.isAiSuggestion ? (
    <span className='tile-caption'>New idea</span>
  ) : (
    own && !ownOnLabel && <span className='tile-caption'>Yours</span>
  );
  const prepBadge = plan.prep === 'locked' && (
    <span className='tile-prep-badge' title='Meal prep'>
      🍱
    </span>
  );
  const body = (
    <>
      {empty ? (
        <div className='tile-photo tile-photo--blank'>
          {!row && <span className='tile-empty-text'>{emptyText}</span>}
        </div>
      ) : (
        <DishPhoto
          className='tile-photo'
          url={plan.mealImageUrl}
          name={plan.mealName ?? ''}
        />
      )}
      {row ? (
        <span className='tile-text'>
          {label && (
            <span className='tile-label'>
              {ownOnLabel ? `${label} · Yours` : label}
            </span>
          )}
          <span className={`tile-name${empty ? ' is-empty' : ''}`}>
            {empty ? emptyText : plan.mealName}
          </span>
          {caption}
        </span>
      ) : (
        <>
          {!empty && <span className='tile-name'>{plan.mealName}</span>}
          {caption}
        </>
      )}
    </>
  );

  return (
    <div className={cls}>
      {onOpen ? (
        <button type='button' className='tile-open' onClick={onOpen}>
          {body}
        </button>
      ) : (
        <div className='tile-open'>{body}</div>
      )}
      {prepBadge}
      {dirty && <span className='tile-dirty-dot' aria-label='Changed' />}
      {onShuffle && (
        <button
          type='button'
          className={`tile-shuffle${row ? ' tile-shuffle--inline' : ''}`}
          aria-label={`Shuffle ${plan.mealName ?? 'this meal'}`}
          onClick={onShuffle}
        >
          <i className='fa-solid fa-shuffle' aria-hidden='true' />
        </button>
      )}
    </div>
  );
}
