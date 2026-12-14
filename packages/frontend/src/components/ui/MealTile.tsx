import '../../styles/components/meal.css';
import type { MealCardPlan } from '../../types/plan';

export const PLACEHOLDER_IMG =
  'https://thetac.tech/wp-content/uploads/2024/09/placeholder-288.png';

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

  const empty = plan.mealId === null && !plan.isAiSuggestion;
  const emptyText = plan.noMatch
    ? 'No dish fits your preferences'
    : 'Not planned';
  const caption = plan.isAiSuggestion && (
    <span className='tile-caption'>New idea</span>
  );
  const body = (
    <>
      {empty ? (
        <div className='tile-photo tile-photo--blank'>
          {!row && <span className='tile-empty-text'>{emptyText}</span>}
        </div>
      ) : (
        <img
          className='tile-photo'
          src={plan.mealImageUrl || PLACEHOLDER_IMG}
          alt=''
          loading='lazy'
        />
      )}
      {row ? (
        <span className='tile-text'>
          {label && <span className='tile-label'>{label}</span>}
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
