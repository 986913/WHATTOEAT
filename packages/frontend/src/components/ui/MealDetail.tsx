import type { ReactNode } from 'react';
import Offcanvas from 'react-bootstrap/Offcanvas';
import '../../styles/components/meal.css';
import type { MealCardPlan } from '../../types/plan';
import { useIsMobile } from '../../hooks/useIsMobile';
import Button from './Button';
import { PLACEHOLDER_IMG } from './MealTile';

interface MealDetailProps {
  plan: MealCardPlan | null;
  typeLabel: string;
  dateLabel: string;
  onClose: () => void;
  onVideo?: (url: string) => void;
  onShuffle?: () => void;
  onHide?: () => void;
  hideDisabledReason?: string;
  /** AI "New idea" only */
  onSaveToLibrary?: () => void;
  extraAction?: ReactNode;
}

export default function MealDetail({
  plan,
  typeLabel,
  dateLabel,
  onClose,
  onVideo,
  onShuffle,
  onHide,
  hideDisabledReason,
  onSaveToLibrary,
  extraAction,
}: MealDetailProps) {
  const isMobile = useIsMobile();
  if (!plan) return null;

  const ingredients =
    plan.mealIngredients?.map((i) => i.name) ??
    plan.suggestionIngredients ??
    [];

  return (
    <Offcanvas
      show
      onHide={onClose}
      placement={isMobile ? 'bottom' : 'end'}
      className='meal-detail'
      aria-labelledby='meal-detail-title'
    >
      <Offcanvas.Header closeButton />
      <Offcanvas.Body>
        {(plan.mealImageUrl || !plan.isAiSuggestion) && (
          <img
            className='md-photo'
            src={plan.mealImageUrl || PLACEHOLDER_IMG}
            alt=''
          />
        )}
        <h2 id='meal-detail-title' className='md-name'>
          {plan.mealName}
        </h2>
        <div className='md-meta'>{`${typeLabel} · ${dateLabel}`}</div>
        {ingredients.length > 0 && (
          <p className='md-ingredients'>{ingredients.join(' · ')}</p>
        )}
        {plan.reason && <p className='md-reason'>{plan.reason}</p>}

        <div className='md-actions'>
          {onVideo && plan.mealVideoUrl && (
            <Button variant='quiet' onClick={() => onVideo(plan.mealVideoUrl!)}>
              <i className='fa-solid fa-play' aria-hidden='true' /> Video
            </Button>
          )}
          {onShuffle && (
            <Button variant='quiet' onClick={onShuffle}>
              <i className='fa-solid fa-shuffle' aria-hidden='true' /> Shuffle
            </Button>
          )}
          {onSaveToLibrary && plan.isAiSuggestion && plan.mealId === null && (
            <Button variant='quiet' onClick={onSaveToLibrary}>
              Add to my dishes
            </Button>
          )}
          {extraAction}
        </div>

        {onHide && (
          <div className='md-hide'>
            <Button
              variant='quiet'
              onClick={onHide}
              disabled={!!hideDisabledReason}
            >
              Don't suggest again
            </Button>
            {hideDisabledReason && (
              <div className='md-hide-reason'>{hideDisabledReason}</div>
            )}
          </div>
        )}
      </Offcanvas.Body>
    </Offcanvas>
  );
}
