import { render, screen } from '@testing-library/react';
import WeekGrid from './WeekGrid';
import type { MealCardPlan } from '../types/plan';

let mockMobile = false;
jest.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => mockMobile }));
afterEach(() => {
  mockMobile = false;
});

const slotsFor = (dates: string[]): MealCardPlan[] =>
  dates.flatMap((date, d) =>
    [1, 2, 3].map((typeId) => ({
      date,
      typeId,
      mealId: d * 3 + typeId,
      mealName: `Meal ${date} ${typeId}`,
    })),
  );

const THU_SUN = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];

const renderGrid = (
  dates: string[],
  extra: Partial<Parameters<typeof WeekGrid>[0]> = {},
) =>
  render(
    <WeekGrid
      dates={dates}
      slots={slotsFor(dates)}
      today='2026-12-17'
      dirtyKeys={new Set()}
      busyKeys={new Set()}
      scratch={false}
      onOpen={() => {}}
      onShuffle={() => {}}
      {...extra}
    />,
  );

test('4 dates render 12 tiles and mark today', () => {
  const { container } = renderGrid(THU_SUN);
  expect(container.querySelectorAll('.tile')).toHaveLength(12);
  expect(screen.getByText('Thu 17 · today')).toBeInTheDocument();
});

test('dirty slots show the dot', () => {
  const { container } = renderGrid(THU_SUN, {
    dirtyKeys: new Set(['2026-12-18-2']),
  });
  expect(container.querySelectorAll('.tile-dirty-dot')).toHaveLength(1);
});

test('past days are dimmed and not clickable', () => {
  renderGrid(['2026-12-16', ...THU_SUN]);
  expect(
    screen.queryByRole('button', { name: 'Meal 2026-12-16 1' }),
  ).toBeNull();
  expect(screen.getByText('Meal 2026-12-16 1').closest('.tile')).toHaveClass(
    'is-dimmed',
  );
  expect(
    screen.getByRole('button', { name: 'Meal 2026-12-17 1' }),
  ).toBeInTheDocument();
});

test('scratch adds the scratch-paper surface', () => {
  const { container } = renderGrid(THU_SUN, { scratch: true });
  expect(container.firstChild).toHaveClass('is-scratch');
});

test('a 9-day weekend range marks where next week starts', () => {
  const dates = [
    '2026-12-19',
    '2026-12-20',
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-27',
  ];
  const { container } = renderGrid(dates);
  expect(container.querySelector('.wg-week-break')).toHaveTextContent('Mon 21');
});

test('on a phone each meal is a compact row labelled with its type', () => {
  mockMobile = true;
  const { container } = renderGrid(THU_SUN);
  expect(container.querySelectorAll('.tile--row')).toHaveLength(12);
  expect(container.querySelectorAll('.tile--large')).toHaveLength(0);
  expect(
    screen.getByRole('button', { name: /Dinner.*Meal 2026-12-18 3/ }),
  ).toBeInTheDocument();
});

test('the week grid marks own dishes, past days included', () => {
  const dates = ['2026-12-16', '2026-12-17'];
  const slots = slotsFor(dates).map((s) =>
    s.typeId === 2 ? { ...s, isOwnMeal: true } : s,
  );
  const props = {
    dates,
    slots,
    today: '2026-12-17',
    dirtyKeys: new Set<string>(),
    busyKeys: new Set<string>(),
    scratch: false,
    onOpen: () => {},
    onShuffle: () => {},
  };
  const { rerender } = render(<WeekGrid {...props} />);
  expect(screen.getAllByText('Yours')).toHaveLength(2);
  mockMobile = true;
  rerender(<WeekGrid {...props} slots={[...slots]} />);
  expect(screen.getAllByText('Lunch · Yours')).toHaveLength(2);
});
