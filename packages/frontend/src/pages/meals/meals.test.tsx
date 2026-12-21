import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Meals from './index';
import axios from '../../utils/axios';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));
const mocked = axios as jest.Mocked<typeof axios>;

const MEALS = [
  {
    id: 1,
    name: 'Chili',
    imageUrl: '',
    videoUrl: '',
    types: [{ id: 2, name: 'lunch' }],
    ingredients: [{ id: 1, name: 'beans' }],
    creator: null,
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mocked.get.mockImplementation(async (url: string, config?: any) =>
    url === '/ingredients'
      ? { data: [] }
      : {
          data: {
            meals: MEALS,
            mealsTotalCount: 25,
            currPage: config?.params?.page,
          },
        },
  );
});

const mealsCalls = () =>
  mocked.get.mock.calls.filter(([url]) => url === '/meals');
const lastMealsParams = () => mealsCalls().at(-1)?.[1]?.params;

const renderPage = async () => {
  render(<Meals />);
  await screen.findByText('Chili');
};

describe('Meals page: meal prep filter', () => {
  it('starts unchecked and does not filter', async () => {
    await renderPage();

    expect(
      screen.getByRole('checkbox', { name: 'Meal prep friendly' }),
    ).not.toBeChecked();
    expect(lastMealsParams()).not.toHaveProperty('mealPrep');
  });

  it('checking it fetches page 1 with only meal prep friendly meals', async () => {
    await renderPage();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Meal prep friendly' }));

    await waitFor(() =>
      expect(lastMealsParams()).toEqual({ page: 1, limit: 10, mealPrep: true }),
    );
    expect(mealsCalls()).toHaveLength(2);
  });

  it('keeps the filter when changing page', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Meal prep friendly' }));
    await waitFor(() => expect(mealsCalls()).toHaveLength(2));

    fireEvent.click(screen.getByText('2'));

    await waitFor(() =>
      expect(lastMealsParams()).toEqual({ page: 2, limit: 10, mealPrep: true }),
    );
  });

  it('checking it on page 2 goes back to page 1 with one fetch', async () => {
    await renderPage();
    fireEvent.click(screen.getByText('2'));
    await waitFor(() => expect(lastMealsParams()).toMatchObject({ page: 2 }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Meal prep friendly' }));

    await waitFor(() =>
      expect(lastMealsParams()).toEqual({ page: 1, limit: 10, mealPrep: true }),
    );
    expect(mealsCalls()).toHaveLength(3);
  });

  it('unchecking it shows all meals again', async () => {
    await renderPage();
    const box = screen.getByRole('checkbox', { name: 'Meal prep friendly' });

    fireEvent.click(box);
    await waitFor(() => expect(lastMealsParams()).toHaveProperty('mealPrep'));
    fireEvent.click(box);

    await waitFor(() => expect(mealsCalls()).toHaveLength(3));
    expect(lastMealsParams()).not.toHaveProperty('mealPrep');
  });

  it('Clear All Filters unchecks it', async () => {
    await renderPage();
    const box = screen.getByRole('checkbox', { name: 'Meal prep friendly' });
    fireEvent.click(box);
    await waitFor(() => expect(mealsCalls()).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: 'Clear All Filters' }));

    expect(box).not.toBeChecked();
    await waitFor(() => expect(mealsCalls()).toHaveLength(3));
    expect(lastMealsParams()).not.toHaveProperty('mealPrep');
  });
});
