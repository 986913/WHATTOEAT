import {
  planRange,
  displayRange,
  datesInRange,
  formatRangeLabel,
  rangeTitle,
  prepWeekStart,
  weekStartOf,
  notebookWeekLabel,
} from './week';

test.each([
  ['2026-12-14', '2026-12-14', '2026-12-20', 7], // Mon
  ['2026-12-17', '2026-12-17', '2026-12-20', 4], // Thu
  ['2026-12-19', '2026-12-19', '2026-12-27', 9], // Sat
  ['2026-12-20', '2026-12-20', '2026-12-27', 8], // Sun
  ['2026-12-31', '2026-12-31', '2027-01-03', 4], // Thu, year boundary
])('planRange(%s)', (today, start, end, days) =>
  expect(planRange(today)).toEqual({ start, end, days }),
);

test('displayRange mid-week starts Monday', () =>
  expect(displayRange('2026-12-17')).toEqual({
    start: '2026-12-14',
    end: '2026-12-20',
    days: 7,
  }));

test('displayRange on Saturday equals planRange', () =>
  expect(displayRange('2026-12-19')).toEqual(planRange('2026-12-19')));

test('labels', () => {
  expect(formatRangeLabel(planRange('2026-12-17'))).toBe('Thu 17 – Sun 20');
  expect(formatRangeLabel(planRange('2026-12-31'))).toBe(
    'Thu Dec 31 – Sun Jan 3',
  );
});

test('datesInRange', () =>
  expect(datesInRange(planRange('2026-12-31'))).toEqual([
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ]));

test('rangeTitle', () => {
  expect(rangeTitle('2026-12-17')).toBe('This week');
  expect(rangeTitle('2026-12-20')).toBe('Coming up');
});

test.each([
  ['2026-12-23', '2026-12-21'], // Wed: this week's Monday
  ['2026-12-26', '2026-12-28'], // Sat: next Monday
  ['2026-12-27', '2026-12-28'], // Sun: next Monday
])('prepWeekStart(displayRange(%s))', (today, monday) =>
  expect(prepWeekStart(displayRange(today))).toBe(monday),
);

test('prepWeekStart is null when the range has no Monday', () =>
  expect(
    prepWeekStart({ start: '2026-12-22', end: '2026-12-24', days: 3 }),
  ).toBeNull());

test.each([
  ['2026-12-14', '2026-12-14'], // Mon
  ['2026-12-17', '2026-12-14'], // Thu
  ['2026-12-20', '2026-12-14'], // Sun belongs to the week that started Monday
  ['2027-01-01', '2026-12-28'], // Fri, year boundary
])('weekStartOf(%s)', (date, monday) => expect(weekStartOf(date)).toBe(monday));

test('notebookWeekLabel is the Mon–Sun week, lower case', () => {
  expect(notebookWeekLabel('2026-12-21')).toBe('dec 21 – 27'); // Monday
  expect(notebookWeekLabel('2026-12-27')).toBe('dec 21 – 27'); // Sunday stays in its week
});

test('notebookWeekLabel crosses months', () => {
  expect(notebookWeekLabel('2026-12-30')).toBe('dec 28 – jan 3');
});
