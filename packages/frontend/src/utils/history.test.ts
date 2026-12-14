import { emptyWeekLabel, historyWeek, historyWeeks } from './history';
import { formatRangeLabel } from './week';

const T = '2026-12-13'; // Sunday

test('this week is mon to yesterday', () => {
  const w = historyWeek(T, 0)!;
  expect(w.title).toBe('This week · Mon 7 – Sat 12');
  expect(w.range.start).toBe('2026-12-07');
  expect(w.range.end).toBe('2026-12-12');
  expect(w.dates).toHaveLength(6);
  expect(w.key).toBe('2026-12-07');
});

test('last week is the full week before', () => {
  const w = historyWeek(T, 1)!;
  expect(w.title).toBe(
    'Last week · ' +
      formatRangeLabel({ start: '2026-11-30', end: '2026-12-06', days: 7 }),
  );
  expect(w.dates).toHaveLength(7);
});

test('older weeks are titled by their monday', () => {
  expect(historyWeek(T, 2)!.title.startsWith('Week of Nov 23 · ')).toBe(true);
});

test('monday has no this-week group', () => {
  expect(historyWeek('2026-12-14', 0)).toBeNull();
  const titles = historyWeeks('2026-12-14', 0, 2).weeks.map((w) => w.title);
  expect(titles[0].startsWith('Last week')).toBe(true);
  expect(titles).toHaveLength(2);
});

test('crossing a year keeps both months', () => {
  const label = formatRangeLabel({
    start: '2026-12-28',
    end: '2027-01-03',
    days: 7,
  });
  expect(historyWeek('2027-01-06', 1)!.title).toBe('Last week · ' + label);
  expect(label).toContain('Dec');
  expect(label).toContain('Jan');
});

test('historyWeeks pages two at a time', () => {
  const { weeks, nextIndex } = historyWeeks(T, 0, 2);
  expect(weeks.map((w) => w.key)).toEqual(['2026-12-07', '2026-11-30']);
  expect(nextIndex).toBe(2);
  expect(historyWeeks(T, nextIndex, 2).weeks.map((w) => w.key)).toEqual([
    '2026-11-23',
    '2026-11-16',
  ]);
});

test('emptyWeekLabel', () => {
  expect(emptyWeekLabel(historyWeek(T, 2)!)).toBe(
    'Week of Nov 23 · nothing planned',
  );
});
