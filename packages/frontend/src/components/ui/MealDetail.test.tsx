import { fireEvent, render, screen } from '@testing-library/react';
import MealDetail from './MealDetail';
import type { MealCardPlan } from '../../types/plan';

const plan: MealCardPlan = {
  date: '2026-12-17',
  typeId: 2,
  mealId: 5,
  mealName: 'Braised shrimp',
  mealIngredients: [
    { id: 1, name: 'shrimp' },
    { id: 2, name: 'scallion' },
  ],
};

const base = { typeLabel: 'Lunch', dateLabel: 'Thu Dec 17', onClose: () => {} };

test('shows name, type and date, and ingredients', () => {
  render(<MealDetail plan={plan} {...base} />);
  expect(
    screen.getByRole('heading', { name: 'Braised shrimp' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Lunch · Thu Dec 17')).toBeInTheDocument();
  expect(screen.getByText('shrimp · scallion')).toBeInTheDocument();
});

test("Don't suggest again calls onHide", () => {
  const onHide = jest.fn();
  render(<MealDetail plan={plan} {...base} onHide={onHide} />);
  fireEvent.click(screen.getByRole('button', { name: "Don't suggest again" }));
  expect(onHide).toHaveBeenCalledTimes(1);
});

test('hide is disabled with a reason', () => {
  const onHide = jest.fn();
  render(
    <MealDetail
      plan={plan}
      {...base}
      onHide={onHide}
      hideDisabledReason='Save or discard your changes first'
    />,
  );
  expect(
    screen.getByRole('button', { name: "Don't suggest again" }),
  ).toBeDisabled();
  expect(
    screen.getByText('Save or discard your changes first'),
  ).toBeInTheDocument();
});

test('AI idea shows reason and Add to my dishes', () => {
  const onSaveToLibrary = jest.fn();
  render(
    <MealDetail
      plan={{
        ...plan,
        mealId: null,
        isAiSuggestion: true,
        reason: 'Light and quick',
        mealIngredients: undefined,
        suggestionIngredients: ['rice noodles'],
      }}
      {...base}
      onSaveToLibrary={onSaveToLibrary}
    />,
  );
  expect(screen.getByText('Light and quick')).toBeInTheDocument();
  expect(screen.getByText('rice noodles')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Add to my dishes' }));
  expect(onSaveToLibrary).toHaveBeenCalled();
});

test('null plan renders nothing', () => {
  render(<MealDetail plan={null} {...base} />);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('an empty slot is titled Not planned and offers Pick a meal', () => {
  const { container } = render(
    <MealDetail
      plan={{ date: '2026-12-18', typeId: 2, mealId: null }}
      {...base}
      onShuffle={() => {}}
    />,
  );
  expect(
    screen.getByRole('heading', { name: 'Not planned' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: /Pick a meal/ }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Shuffle$/ })).toBeNull();
  expect(document.querySelector('.md-photo')).toBeNull();
  expect(container.querySelector('.dish-letter')).toBeNull();
});

test('a no-match slot is titled with its reason', () => {
  render(
    <MealDetail
      plan={{ date: '2026-12-18', typeId: 2, mealId: null, noMatch: true }}
      {...base}
      onShuffle={() => {}}
    />,
  );
  expect(
    screen.getByRole('heading', { name: 'No dish fits your preferences' }),
  ).toBeInTheDocument();
});

test('own dish says Your dish', () => {
  render(<MealDetail plan={{ ...plan, isOwnMeal: true }} {...base} />);
  expect(screen.getByText('Your dish')).toHaveClass('md-source');
});

test('built-in dish says From MealDice', () => {
  render(<MealDetail plan={plan} {...base} />);
  expect(screen.getByText('From MealDice')).toHaveClass('md-source');
});

test('empty slots and AI suggestions have no source line', () => {
  const { rerender } = render(
    <MealDetail
      plan={{ ...plan, mealId: null, mealName: undefined }}
      {...base}
    />,
  );
  expect(document.querySelector('.md-source')).toBeNull();
  rerender(
    <MealDetail
      plan={{ ...plan, mealId: null, isAiSuggestion: true, mealName: 'Idea' }}
      {...base}
    />,
  );
  expect(document.querySelector('.md-source')).toBeNull();
});

test('read-only detail still shows where the dish is from', () => {
  // History passes no onShuffle/onHide; onVideo only
  render(
    <MealDetail
      plan={{ ...plan, isOwnMeal: true }}
      {...base}
      onVideo={() => {}}
    />,
  );
  expect(screen.getByText('Your dish')).toBeInTheDocument();
});
