import dayjs from 'dayjs';

export type DateRange = { start: string; end: string; days: number };

const FMT = 'YYYY-MM-DD';

const range = (start: dayjs.Dayjs, end: dayjs.Dayjs): DateRange => ({
  start: start.format(FMT),
  end: end.format(FMT),
  days: end.diff(start, 'day') + 1,
});

const isWeekend = (d: dayjs.Dayjs) => d.day() === 0 || d.day() === 6;

/**
 * The editable range: today through this Sunday on Mon–Fri; on Sat/Sun,
 * today through *next* Sunday, so today is always included.
 */
export function planRange(today: string): DateRange {
  const t = dayjs(today);
  const d = t.day(); // 0 = Sun … 6 = Sat
  const toSunday = d === 6 ? 8 : d === 0 ? 7 : 7 - d;
  return range(t, t.add(toSunday, 'day'));
}

/** What the grid shows: the whole Mon–Sun week mid-week; planRange on weekends. */
export function displayRange(today: string): DateRange {
  const t = dayjs(today);
  if (isWeekend(t)) return planRange(today);
  return range(t.subtract(t.day() - 1, 'day'), dayjs(planRange(today).end));
}

export function datesInRange(r: DateRange): string[] {
  return Array.from({ length: r.days }, (_, i) =>
    dayjs(r.start).add(i, 'day').format(FMT),
  );
}

/** "Thu 17 – Sun 20", or "Thu Dec 31 – Sun Jan 3" across months. */
export function formatRangeLabel(r: DateRange): string {
  const s = dayjs(r.start);
  const e = dayjs(r.end);
  const fmt =
    s.month() === e.month() && s.year() === e.year() ? 'ddd D' : 'ddd MMM D';
  return `${s.format(fmt)} – ${e.format(fmt)}`;
}

export function rangeTitle(today: string): 'This week' | 'Coming up' {
  return isWeekend(dayjs(today)) ? 'Coming up' : 'This week';
}

/** The Monday that keys a meal prep week: the first Monday in the range. */
export function prepWeekStart(range: DateRange): string | null {
  return datesInRange(range).find((d) => dayjs(d).day() === 1) ?? null;
}

/** The Monday on or before a date (Sunday belongs to the week before). */
export function weekStartOf(date: string): string {
  const d = dayjs(date);
  return d.subtract((d.day() + 6) % 7, 'day').format(FMT);
}

/** The Mon–Sun week holding `today`, for the sign-in notebook: "dec 21 – 27", or "dec 28 – jan 3". */
export function notebookWeekLabel(today: string): string {
  const s = dayjs(weekStartOf(today));
  const e = s.add(6, 'day');
  const end = e.month() === s.month() ? e.format('D') : e.format('MMM D');
  return `${s.format('MMM D')} – ${end}`.toLowerCase();
}
