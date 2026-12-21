import '../styles/components/MealPrepPanel.css';
import { useEffect, useRef, useState } from 'react';
import {
  confirmPrep,
  getPrepWeek,
  rollPrep,
  setPrepEnabled,
  type PrepMeal,
  type PrepWeek,
} from '../api/mealPrep';
import Button from './ui/Button';
import DishPhoto from './ui/DishPhoto';

interface MealPrepPanelProps {
  weekStart: string;
  today: string;
  /** turning on replaces the saved Mon–Fri plan, so ask first */
  confirmOnEnable: boolean;
  onChanged: () => void;
  onError: (msg: string) => void;
}

export default function MealPrepPanel({
  weekStart,
  today,
  confirmOnEnable,
  onChanged,
  onError,
}: MealPrepPanelProps) {
  const [prep, setPrep] = useState<PrepWeek | null>(null);
  const [candidate, setCandidate] = useState<PrepMeal | null>(null);
  const [emptyPool, setEmptyPool] = useState(false);
  const [busy, setBusy] = useState(false);
  /** the week on screen: results of actions started for another week are dropped */
  const weekRef = useRef(weekStart);
  weekRef.current = weekStart;

  useEffect(() => {
    let cancelled = false;
    setPrep(null);
    setBusy(false);
    setCandidate(null);
    setEmptyPool(false);
    getPrepWeek(weekStart)
      .then((p) => {
        if (!cancelled) setPrep(p);
      })
      .catch(() => {
        if (!cancelled) onError('Failed to load meal prep');
      });
    return () => {
      cancelled = true;
    };
    // onError is a fresh function each render; reload only when the week changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  if (!prep) return null;

  const run = async (
    action: (isCurrent: () => boolean) => Promise<void>,
    failure: string,
  ) => {
    const started = weekStart;
    const isCurrent = () => weekRef.current === started;
    setBusy(true);
    try {
      await action(isCurrent);
    } catch {
      if (isCurrent()) onError(failure);
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };

  const toggle = () => {
    const next = !prep.enabled;
    if (
      !next &&
      prep.meal &&
      !window.confirm(
        'Turn off meal prep for this week? Your prep lunches will be removed.',
      )
    )
      return;
    if (
      next &&
      confirmOnEnable &&
      !window.confirm(
        'Turn on meal prep? Saved breakfasts and lunches for Mon–Fri will be replaced.',
      )
    )
      return;
    void run(async (isCurrent) => {
      const updated = await setPrepEnabled(weekStart, next, today);
      onChanged();
      if (!isCurrent()) return;
      setPrep(updated);
      setCandidate(null);
      setEmptyPool(false);
    }, 'Failed to update meal prep');
  };

  const roll = () =>
    run(async (isCurrent) => {
      const { meal } = await rollPrep(
        weekStart,
        candidate?.id ?? prep.meal?.id,
      );
      if (!isCurrent()) return;
      setEmptyPool(meal === null && !candidate);
      // an empty re-roll keeps the current candidate
      if (meal) setCandidate(meal);
    }, 'Failed to roll a prep dish');

  const confirm = () =>
    candidate &&
    run(async (isCurrent) => {
      const updated = await confirmPrep(weekStart, candidate.id, today);
      onChanged();
      if (!isCurrent()) return;
      setPrep(updated);
      setCandidate(null);
    }, 'Failed to save your prep dish');

  const shown = candidate ?? prep.meal;

  return (
    <section className='mp' aria-label='Meal prep'>
      <div className='mp-head'>
        <label className='mp-toggle'>
          <input
            type='checkbox'
            checked={prep.enabled}
            disabled={busy}
            onChange={toggle}
          />
          <span>🍱 Meal prep</span>
        </label>
      </div>
      {prep.enabled && (
        <div className='mp-body'>
          {shown && (
            <div className='mp-dish'>
              <DishPhoto
                className='mp-photo'
                url={shown.imageUrl}
                name={shown.name}
              />
              <span className='mp-name'>{shown.name}</span>
              {!candidate && shown.videoUrl && (
                <a href={shown.videoUrl} target='_blank' rel='noopener noreferrer'>
                  🔗 Recipe
                </a>
              )}
            </div>
          )}
          {emptyPool && (
            <p className='mp-empty'>No prep dishes match your preferences</p>
          )}
          <div className='mp-actions'>
            <Button variant='quiet' onClick={roll} busy={busy}>
              {candidate || prep.meal ? 'Roll again' : '🎲 Roll'}
            </Button>
            {candidate && (
              <Button variant='primary' onClick={confirm} busy={busy}>
                Prep this
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
