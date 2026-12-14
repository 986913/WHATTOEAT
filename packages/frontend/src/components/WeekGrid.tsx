import dayjs from 'dayjs';
import '../styles/components/WeekGrid.css';
import { slotKey, type MealCardPlan } from '../types/plan';
import { getMealType } from '../utils/mealPlan';
import { useIsMobile } from '../hooks/useIsMobile';
import MealTile from './ui/MealTile';

interface WeekGridProps {
  dates: string[];
  slots: MealCardPlan[];
  today: string;
  dirtyKeys: Set<string>;
  busyKeys: Set<string>;
  /** draft → dot-grid scratch-paper surface */
  scratch: boolean;
  onOpen: (slot: MealCardPlan) => void;
  onShuffle: (slot: MealCardPlan) => void;
}

const TYPES = [1, 2, 3];

export default function WeekGrid({
  dates,
  slots,
  today,
  dirtyKeys,
  busyKeys,
  scratch,
  onOpen,
  onShuffle,
}: WeekGridProps) {
  const isMobile = useIsMobile();
  const byKey = new Map(slots.map((p) => [slotKey(p), p]));
  // In a 9-day weekend range, next week starts at the first Monday after day 0
  const breakAt =
    dates.length > 7
      ? dates.findIndex((d, i) => i > 0 && dayjs(d).day() === 1)
      : -1;

  const tile = (date: string, typeId: number, size: 'grid' | 'large') => {
    const plan = byKey.get(slotKey({ date, typeId })) ?? {
      date,
      typeId,
      mealId: null,
    };
    const past = date < today;
    const key = slotKey(plan);
    return (
      <MealTile
        key={key}
        plan={plan}
        size={size}
        dimmed={past}
        dirty={dirtyKeys.has(key)}
        busy={busyKeys.has(key)}
        onOpen={past ? undefined : () => onOpen(plan)}
        onShuffle={past || plan.isSkeleton ? undefined : () => onShuffle(plan)}
      />
    );
  };

  const dayLabel = (date: string) => {
    const label = dayjs(date).format('ddd D');
    return date === today ? `${label} · today` : label;
  };

  const rootCls = `wg${scratch ? ' is-scratch' : ''}`;

  if (isMobile) {
    return (
      <div className={rootCls}>
        {dates.map((date) => (
          <section
            key={date}
            className={`wg-day${date < today ? ' is-past' : ''}`}
          >
            <h2 className={`wg-day-title${date === today ? ' is-today' : ''}`}>
              {dayjs(date).format('dddd D')}
              {date === today && <span className='wg-today-tag'> · today</span>}
            </h2>
            <div className='wg-day-meals'>
              {TYPES.map((typeId) => (
                <div key={typeId}>
                  <div className='wg-type-label'>
                    {getMealType(typeId).label}
                  </div>
                  {tile(date, typeId, 'large')}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className={rootCls} style={{ ['--days' as string]: dates.length }}>
      <div className='wg-grid'>
        <div />
        {dates.map((date, i) => (
          <div
            key={date}
            className={[
              'wg-head',
              date === today && 'is-today',
              i === breakAt && 'wg-week-break',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {dayLabel(date)}
          </div>
        ))}
        {TYPES.map((typeId) => [
          <div key={`label-${typeId}`} className='wg-type-label wg-row-label'>
            {getMealType(typeId).label}
          </div>,
          ...dates.map((date, i) => (
            <div
              key={`${date}-${typeId}`}
              className={[
                'wg-cell',
                date === today && 'is-today',
                i === breakAt && 'wg-week-break-col',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {tile(date, typeId, 'grid')}
            </div>
          )),
        ])}
      </div>
    </div>
  );
}
