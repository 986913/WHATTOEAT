import { act, fireEvent, render, screen } from '@testing-library/react';
import MealPrepPanel from './MealPrepPanel';
import * as api from '../api/mealPrep';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));
jest.mock('../api/mealPrep');
const mocked = api as jest.Mocked<typeof api>;

const dish = (id: number, name: string): api.PrepMeal => ({
  id,
  name,
  imageUrl: '',
  videoUrl: `https://v.test/${id}`,
  cuisine: null,
});

const renderPanel = (over: Record<string, unknown> = {}) => {
  const props = {
    weekStart: '2026-12-21',
    today: '2026-12-20',
    confirmOnEnable: false,
    onChanged: jest.fn(),
    onError: jest.fn(),
    ...over,
  };
  render(<MealPrepPanel {...props} />);
  return props;
};

beforeEach(() => {
  jest.resetAllMocks();
});

test('rolls, re-rolls excluding the candidate, and confirms', async () => {
  mocked.getPrepWeek.mockResolvedValue({ enabled: true, meal: null });
  mocked.rollPrep
    .mockResolvedValueOnce({ meal: dish(1, 'Chili') })
    .mockResolvedValueOnce({ meal: dish(2, 'Curry') });
  mocked.confirmPrep.mockResolvedValue({
    enabled: true,
    meal: dish(2, 'Curry'),
  });
  const { onChanged } = renderPanel();
  fireEvent.click(await screen.findByRole('button', { name: '🎲 Roll' }));
  expect(await screen.findByText('Chili')).toBeInTheDocument();
  expect(mocked.rollPrep).toHaveBeenLastCalledWith('2026-12-21', undefined);
  fireEvent.click(screen.getByRole('button', { name: 'Roll again' }));
  expect(await screen.findByText('Curry')).toBeInTheDocument();
  expect(mocked.rollPrep).toHaveBeenLastCalledWith('2026-12-21', 1);
  fireEvent.click(screen.getByRole('button', { name: 'Prep this' }));
  expect(await screen.findByText('🔗 Recipe')).toBeInTheDocument();
  expect(mocked.confirmPrep).toHaveBeenCalledWith(
    '2026-12-21',
    2,
    '2026-12-20',
  );
  expect(onChanged).toHaveBeenCalledTimes(1);
});

test('shows the confirmed dish with a recipe link to videoUrl', async () => {
  mocked.getPrepWeek.mockResolvedValue({
    enabled: true,
    meal: dish(7, 'Braise'),
  });
  renderPanel();
  expect(await screen.findByText('Braise')).toBeInTheDocument();
  const link = screen.getByRole('link', { name: '🔗 Recipe' });
  expect(link).toHaveAttribute('href', 'https://v.test/7');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

test('turning off with a dish asks first and does nothing on cancel', async () => {
  mocked.getPrepWeek.mockResolvedValue({
    enabled: true,
    meal: dish(7, 'Braise'),
  });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  const { onChanged } = renderPanel();
  fireEvent.click(await screen.findByRole('checkbox', { name: '🍱 Meal prep' }));
  expect(confirm).toHaveBeenCalledWith(
    'Turn off meal prep for this week? Your prep lunches will be removed.',
  );
  expect(mocked.setPrepEnabled).not.toHaveBeenCalled();
  expect(onChanged).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test('shows the empty-pool message when roll returns null', async () => {
  mocked.getPrepWeek.mockResolvedValue({ enabled: true, meal: null });
  mocked.rollPrep.mockResolvedValue({ meal: null });
  renderPanel();
  fireEvent.click(await screen.findByRole('button', { name: '🎲 Roll' }));
  expect(
    await screen.findByText('No prep dishes match your preferences'),
  ).toBeInTheDocument();
});

test('a roll that resolves after a week change is not applied to the new week', async () => {
  mocked.getPrepWeek.mockResolvedValue({ enabled: true, meal: null });
  let resolveRoll!: (v: { meal: api.PrepMeal | null }) => void;
  mocked.rollPrep.mockReturnValue(new Promise((r) => (resolveRoll = r)));
  const props = {
    weekStart: '2026-12-21',
    today: '2026-12-20',
    confirmOnEnable: false,
    onChanged: jest.fn(),
    onError: jest.fn(),
  };
  const { rerender } = render(<MealPrepPanel {...props} />);
  fireEvent.click(await screen.findByRole('button', { name: '🎲 Roll' }));
  rerender(<MealPrepPanel {...props} weekStart='2026-12-28' />);
  expect(await screen.findByRole('button', { name: '🎲 Roll' })).toBeEnabled();
  await act(async () => resolveRoll({ meal: dish(1, 'Chili') }));
  expect(screen.queryByText('Chili')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Prep this' })).toBeNull();
});

test('Roll again on a confirmed week excludes the confirmed dish', async () => {
  mocked.getPrepWeek.mockResolvedValue({
    enabled: true,
    meal: dish(7, 'Braise'),
  });
  mocked.rollPrep.mockResolvedValue({ meal: dish(8, 'Stew') });
  renderPanel();
  fireEvent.click(await screen.findByRole('button', { name: 'Roll again' }));
  expect(await screen.findByText('Stew')).toBeInTheDocument();
  expect(mocked.rollPrep).toHaveBeenLastCalledWith('2026-12-21', 7);
});
