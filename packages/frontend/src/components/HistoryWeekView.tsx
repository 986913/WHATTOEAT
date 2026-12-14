import dayjs from 'dayjs';
import type { HistoryGroup } from '../hooks/useHistory';
import type { MealCardPlan } from '../types/plan';
import { emptyWeekLabel } from '../utils/history';
import { getMealType } from '../utils/mealPlan';

interface HistoryWeekViewProps {
  group: HistoryGroup;
  isMobile: boolean;
  onOpen: (slot: MealCardPlan) => void;
}

const TYPES = [1, 2, 3];

/** One past week as text: a ledger table on desktop, day blocks on a phone. */
export default function HistoryWeekView({
  group,
  isMobile,
  onOpen,
}: HistoryWeekViewProps) {
  const { week, slots } = group;
  if (slots.length === 0) {
    return (
      <section className='hist-week'>
        <p className='hist-empty-week'>{emptyWeekLabel(week)}</p>
      </section>
    );
  }

  const slotFor = (date: string, typeId: number) =>
    slots.find((s) => s.date === date && s.typeId === typeId);
  const hasDay = (date: string) => slots.some((s) => s.date === date);
  const dish = (s?: MealCardPlan) =>
    !s ? null : s.mealId == null ? (
      <span className='hist-dash'>—</span>
    ) : (
      <button type='button' className='hist-dish' onClick={() => onOpen(s)}>
        {s.mealName}
      </button>
    );

  return (
    <section className='hist-week'>
      <h2 className='hist-week-title'>{week.title}</h2>
      {isMobile ? (
        [...week.dates].reverse().map((date) => (
          <div key={date} className='hist-day'>
            <h3 className='hist-day-title'>{dayjs(date).format('dddd D')}</h3>
            {hasDay(date) ? (
              TYPES.map((typeId) => (
                <div key={typeId} className='hist-line'>
                  <span className='hist-type'>{getMealType(typeId).label}</span>
                  {dish(slotFor(date, typeId))}
                </div>
              ))
            ) : (
              <p className='hist-nothing'>Nothing planned</p>
            )}
          </div>
        ))
      ) : (
        <table className='hist-table'>
          <thead>
            <tr>
              <th aria-label='Meal' />
              {week.dates.map((date) => (
                <th key={date} scope='col'>
                  {dayjs(date).format('ddd D')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TYPES.map((typeId, row) => (
              <tr key={typeId}>
                <th scope='row' className='hist-type'>
                  {getMealType(typeId).label}
                </th>
                {week.dates.map((date) =>
                  hasDay(date) ? (
                    <td key={date}>{dish(slotFor(date, typeId))}</td>
                  ) : row === 0 ? (
                    <td key={date} rowSpan={3} className='hist-nothing'>
                      Nothing planned
                    </td>
                  ) : null,
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
