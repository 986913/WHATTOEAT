import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MealCard, { type MealCardPlan } from './MealCard';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const plan: MealCardPlan = {
  date: '2026-12-12',
  typeId: 2,
  mealId: 5,
  mealName: 'Tofu Salad',
  mealImageUrl: 'http://img/5.jpg',
};

const renderCard = (props: Partial<Parameters<typeof MealCard>[0]> = {}) =>
  render(
    <MemoryRouter>
      <MealCard plan={plan} typeLabel='Lunch' typeIcon='🥗' {...props} />
    </MemoryRouter>,
  );

test('👎 is not rendered without onHide', () => {
  renderCard({ onShuffle: jest.fn() });
  expect(screen.queryByRole('button', { name: 'Not for me' })).not.toBeInTheDocument();
});

test('👎 has a Not for me tooltip, calls onHide and does not flip the card', () => {
  const onHide = jest.fn();
  const onFlip = jest.fn();
  renderCard({ onHide, onFlip });

  const btn = screen.getByRole('button', { name: 'Not for me' });
  expect(btn).toHaveAttribute('title', 'Not for me');
  expect(btn).toHaveTextContent('👎');
  fireEvent.click(btn);

  expect(onHide).toHaveBeenCalledTimes(1);
  expect(onFlip).not.toHaveBeenCalled();
});

test('👎 is disabled while hiding', () => {
  renderCard({ onHide: jest.fn(), isHiding: true });
  expect(screen.getByRole('button', { name: 'Not for me' })).toBeDisabled();
});

test('👎 is not rendered on AI-suggestion or skeleton cards', () => {
  const { rerender } = renderCard({
    onHide: jest.fn(),
    plan: { ...plan, mealId: null, isAiSuggestion: true },
  });
  expect(screen.queryByRole('button', { name: 'Not for me' })).not.toBeInTheDocument();

  rerender(
    <MemoryRouter>
      <MealCard
        plan={{ ...plan, isSkeleton: true }}
        typeLabel='Lunch'
        typeIcon='🥗'
        onHide={jest.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('button', { name: 'Not for me' })).not.toBeInTheDocument();
});

test('no-match card shows the preferences copy and links, with no Shuffle or 👎', () => {
  renderCard({
    plan: { date: '2026-12-12', typeId: 1, mealId: null, noMatch: true },
    typeLabel: 'Breakfast',
    typeIcon: '🍳',
    onShuffle: jest.fn(),
    onHide: jest.fn(),
  });

  expect(
    screen.getByText('No meals match your preferences for breakfast'),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Edit preferences' })).toHaveAttribute(
    'href',
    '/home/preferences',
  );
  expect(screen.getByRole('link', { name: 'Add your own dish' })).toHaveAttribute(
    'href',
    '/home/mymeals',
  );
  expect(screen.queryByRole('button', { name: /Shuffle/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Not for me' })).not.toBeInTheDocument();
});
