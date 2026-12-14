import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GroceryListModal from './GroceryListModal';
import type { MealCardPlan } from '../types/plan';

const ings = (start: number, names: string[]) =>
  names.map((name, i) => ({ id: start + i, name }));

// 12 ingredients across three dishes; the tofu bowl is planned twice
const plans: MealCardPlan[] = [
  {
    date: '2026-12-14',
    typeId: 2,
    mealId: 1,
    mealName: 'Tofu bowl',
    mealIngredients: ings(1, ['tofu', 'rice', 'scallion', 'soy sauce']),
  },
  {
    date: '2026-12-15',
    typeId: 2,
    mealId: 1,
    mealName: 'Tofu bowl',
    mealIngredients: ings(1, ['tofu', 'rice', 'scallion', 'soy sauce']),
  },
  {
    date: '2026-12-14',
    typeId: 3,
    mealId: 2,
    mealName: 'Tomato egg',
    mealIngredients: ings(10, ['tomato', 'egg', 'sugar', 'salt']),
  },
  {
    date: '2026-12-14',
    typeId: 1,
    mealId: 3,
    mealName: 'Oatmeal',
    mealIngredients: ings(20, ['oats', 'milk', 'banana', 'honey']),
  },
];

const renderList = () =>
  render(<GroceryListModal plans={plans} onClose={jest.fn()} />);

test('progress reads as text', async () => {
  const { container } = renderList();
  expect(screen.getByText('0 of 12 bought')).toBeInTheDocument();
  await userEvent.click(screen.getByText('tofu'));
  await userEvent.click(screen.getByText('egg'));
  await userEvent.click(screen.getByText('oats'));
  expect(screen.getByText('3 of 12 bought')).toBeInTheDocument();
  expect(container.querySelector('.gl-progress-bar')).toBeNull();
});

test('ticking crosses an item out', async () => {
  renderList();
  const tofu = screen.getByText('tofu').closest('li');
  expect(tofu).not.toHaveClass('gl-item-checked');
  await userEvent.click(screen.getByText('tofu'));
  expect(tofu).toHaveClass('gl-item-checked');
  expect(screen.getByRole('checkbox', { name: /tofu/ })).toBeChecked();
});

test('no cart emoji', () => {
  renderList();
  expect(screen.queryByText(/🛒/)).toBeNull();
});

test('groups show dish and type with a count', () => {
  renderList();
  expect(screen.getByText('Tofu bowl')).toBeInTheDocument();
  expect(screen.getByText('Lunch · ×2')).toBeInTheDocument();
  expect(screen.getByText('Dinner')).toBeInTheDocument();
});
