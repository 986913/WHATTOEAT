import dayjs from 'dayjs';
import { datesInRange, formatRangeLabel, type DateRange } from './week';

const FMT = 'YYYY-MM-DD';

export type HistoryWeek = {
  /** Monday of the week, YYYY-MM-DD */
  key: string;
  /** "This week · Mon 7 – Sat 12" | "Last week · …" | "Week of Nov 23 · …" */
  title: string;
  /** clipped to yesterday for this week */
  range: DateRange;
  /** dates in range, oldest first */
  dates: string[];
};

const mondayOf = (d: dayjs.Dayjs) => d.subtract((d.day() + 6) % 7, 'day');

const nameOf = (index: number, monday: dayjs.Dayjs) =>
  index === 0
    ? 'This week'
    : index === 1
      ? 'Last week'
      : `Week of ${monday.format('MMM D')}`;

/** index 0 = this week's past days (null on Monday), 1 = last week, 2 = the week before, … */
export function historyWeek(today: string, index: number): HistoryWeek | null {
  const t = dayjs(today);
  const monday = mondayOf(t).subtract(index, 'week');
  const end = index === 0 ? t.subtract(1, 'day') : monday.add(6, 'day');
  if (end.isBefore(monday, 'day')) return null;
  const range: DateRange = {
    start: monday.format(FMT),
    end: end.format(FMT),
    days: end.diff(monday, 'day') + 1,
  };
  return {
    key: range.start,
    title: `${nameOf(index, monday)} · ${formatRangeLabel(range)}`,
    range,
    dates: datesInRange(range),
  };
}

/** the next `count` non-null weeks starting at `fromIndex` */
export function historyWeeks(
  today: string,
  fromIndex: number,
  count: number,
): { weeks: HistoryWeek[]; nextIndex: number } {
  const weeks: HistoryWeek[] = [];
  let i = fromIndex;
  while (weeks.length < count) {
    const w = historyWeek(today, i++);
    if (w) weeks.push(w);
  }
  return { weeks, nextIndex: i };
}

/** "Week of Nov 23 · nothing planned" (or "Last week · nothing planned") */
export function emptyWeekLabel(w: HistoryWeek): string {
  return `${w.title.split(' · ')[0]} · nothing planned`;
}
