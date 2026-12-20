import { fireEvent, render, screen } from '@testing-library/react';
import MealTile from './MealTile';
import type { MealCardPlan } from '../../types/plan';

const plan: MealCardPlan = {
  date: '2026-12-17',
  typeId: 2,
  mealId: 5,
  mealName: 'Braised shrimp',
  mealImageUrl: 'x.jpg',
};

test('dirty tile shows the accent dot', () => {
  const { container } = render(<MealTile plan={plan} size='grid' dirty />);
  expect(container.querySelector('.tile-dirty-dot')).not.toBeNull();
});

test('dimmed tile gets is-dimmed', () => {
  const { container } = render(<MealTile plan={plan} size='grid' dimmed />);
  expect(container.firstChild).toHaveClass('is-dimmed');
});

test('onOpen makes the tile a button named after the meal', () => {
  const onOpen = jest.fn();
  render(<MealTile plan={plan} size='grid' onOpen={onOpen} />);
  fireEvent.click(screen.getByRole('button', { name: /Braised shrimp/ }));
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('without onOpen the tile is not a button', () => {
  render(<MealTile plan={plan} size='grid' />);
  expect(screen.queryByRole('button', { name: /Braised shrimp/ })).toBeNull();
});

test('noMatch tile explains itself', () => {
  render(
    <MealTile
      plan={{ date: plan.date, typeId: 2, mealId: null, noMatch: true }}
      size='grid'
    />,
  );
  expect(screen.getByText('No dish fits your preferences')).toBeInTheDocument();
});

test('empty slot reads Not planned', () => {
  render(
    <MealTile
      plan={{ date: plan.date, typeId: 2, mealId: null }}
      size='grid'
    />,
  );
  expect(screen.getByText('Not planned')).toBeInTheDocument();
});

test('AI suggestion shows New idea', () => {
  render(
    <MealTile
      plan={{ ...plan, mealId: null, isAiSuggestion: true, mealName: 'Pho' }}
      size='grid'
    />,
  );
  expect(screen.getByText('New idea')).toBeInTheDocument();
});

test('onShuffle renders a shuffle control that does not open the tile', () => {
  const onOpen = jest.fn();
  const onShuffle = jest.fn();
  render(
    <MealTile plan={plan} size='grid' onOpen={onOpen} onShuffle={onShuffle} />,
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Shuffle Braised shrimp' }),
  );
  expect(onShuffle).toHaveBeenCalledTimes(1);
  expect(onOpen).not.toHaveBeenCalled();
});

test('row tile: type label and name in one tappable line, shuffle always shown', () => {
  const onShuffle = jest.fn();
  const { container } = render(
    <MealTile
      plan={plan}
      size='row'
      label='Lunch'
      onOpen={() => {}}
      onShuffle={onShuffle}
    />,
  );
  expect(container.firstChild).toHaveClass('tile--row');
  expect(
    screen.getByRole('button', { name: /Lunch.*Braised shrimp/ }),
  ).toBeInTheDocument();
  const shuffle = screen.getByRole('button', {
    name: 'Shuffle Braised shrimp',
  });
  // not the hover-only overlay, which is hidden on touch screens
  expect(shuffle).toHaveClass('tile-shuffle--inline');
  fireEvent.click(shuffle);
  expect(onShuffle).toHaveBeenCalledTimes(1);
});

test('a meal without a photo shows its letter, not a stock image', () => {
  const { container } = render(
    <MealTile plan={{ ...plan, mealImageUrl: undefined }} size='grid' />,
  );
  expect(container.querySelector('img[src*="placeholder-288"]')).toBeNull();
  expect(container.querySelectorAll('.dish-letter')).toHaveLength(1);
});

const own = { ...plan, isOwnMeal: true };

test('own dish says Yours under the name on grid and large tiles', () => {
  const { rerender } = render(<MealTile plan={own} size='grid' />);
  expect(screen.getByText('Yours')).toHaveClass('tile-caption');
  rerender(<MealTile plan={own} size='large' />);
  expect(screen.getByText('Yours')).toBeInTheDocument();
});

test('a built-in dish has no Yours', () => {
  render(<MealTile plan={plan} size='grid' />);
  expect(screen.queryByText(/Yours/)).toBeNull();
});

test('row puts Yours on the label line', () => {
  render(<MealTile plan={own} size='row' label='Lunch' />);
  expect(screen.getByText('Lunch · Yours')).toHaveClass('tile-label');
});

test('row without a label still says Yours', () => {
  render(<MealTile plan={own} size='row' />);
  expect(screen.getByText('Yours')).toBeInTheDocument();
});

test('empty and skeleton tiles never say Yours', () => {
  const { rerender } = render(
    <MealTile
      plan={{ ...own, mealId: null, mealName: undefined }}
      size='grid'
    />,
  );
  expect(screen.queryByText(/Yours/)).toBeNull();
  rerender(
    <MealTile plan={{ ...own, isSkeleton: true }} size='row' label='Lunch' />,
  );
  expect(screen.queryByText(/Yours/)).toBeNull();
});

test('an AI suggestion says New idea, not Yours', () => {
  render(
    <MealTile
      plan={{ ...own, mealId: null, isAiSuggestion: true }}
      size='grid'
    />,
  );
  expect(screen.getByText('New idea')).toBeInTheDocument();
  expect(screen.queryByText(/Yours/)).toBeNull();
});

test('renders — for skipped', () => {
  render(
    <MealTile
      plan={{ date: plan.date, typeId: 1, mealId: null, prep: 'skipped' }}
      size='grid'
    />,
  );
  expect(screen.getByText('—')).toBeInTheDocument();
});

test('renders the prep prompt for pending', () => {
  render(
    <MealTile
      plan={{ date: plan.date, typeId: 2, mealId: null, prep: 'pending' }}
      size='grid'
    />,
  );
  expect(screen.getByText('🍱 Pick your prep dish')).toBeInTheDocument();
});
