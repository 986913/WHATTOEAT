import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import dayjs from 'dayjs';
import WeekPlans from './index';
import * as api from '../../api/preferences';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('axios', () => ({ __esModule: true, default: { isAxiosError: () => false } }));
// The real toast animates via react-transition-group, which triggers act() warnings
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));
jest.mock('../../components/GroceryListModal', () => () => null);
jest.mock('../../components/VideoPreviewModal', () => () => null);
jest.mock('../../api/preferences');
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedAxios = axios as jest.Mocked<typeof axios>;

const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
const later = dayjs().add(4, 'day').format('YYYY-MM-DD');

const options: api.PreferenceOptions = {
  enabled: true,
  dietTypes: [{ value: 'none', emoji: '🍽️', label: 'No restrictions', caption: '', excludedTags: [] }],
  tags: [],
};
const prefs: api.PreferencesView = {
  dietType: 'none',
  avoidTags: [],
  avoidIngredients: [],
  hiddenMeals: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};
const prefsHidden: api.PreferencesView = {
  ...prefs,
  hiddenMeals: [{ id: 12, name: 'Tofu Salad', imageUrl: '' }],
};

const savedRow = (date: string, typeId: number, id: number, name: string) => ({
  date,
  type: { id: typeId },
  meal: { id, name, ingredients: [] },
});
const SAVED = [
  savedRow(tomorrow, 1, 11, 'Avocado Toast'),
  savedRow(tomorrow, 2, 12, 'Tofu Salad'),
  savedRow(tomorrow, 3, 13, 'Paneer Curry'),
  savedRow(later, 1, 14, 'Oatmeal'),
  savedRow(later, 2, 12, 'Tofu Salad'),
  savedRow(later, 3, 15, 'Veggie Pasta'),
];

/** Meal names on the cards (from the image alt text), in page order. */
const cardNames = () =>
  screen.queryAllByRole('img').map((img) => img.getAttribute('alt'));

beforeAll(() => {
  // jsdom has no IntersectionObserver (used for the sticky header)
  (global as any).IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({ currentUser: { id: 1, username: 'u', roles: [] } });
  usePreferencesStore.setState({ options, prefs, loaded: true });
  mockedAxios.get.mockResolvedValue({ data: SAVED });
});

test('👎 on a saved meal on two dates updates both slots, and Undo restores only those', async () => {
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: {
      replacedPlans: 2,
      removedPlans: 0,
      replacements: [
        {
          planId: 2,
          date: tomorrow,
          typeId: 2,
          previousMealId: 12,
          newMeal: { date: tomorrow, typeId: 2, mealId: 22, mealName: 'Lentil Soup' },
        },
        {
          planId: 5,
          date: later,
          typeId: 2,
          previousMealId: 12,
          newMeal: { date: later, typeId: 2, mealId: 23, mealName: 'Bean Wrap' },
        },
        // Conflicts for another reason (e.g. newly tagged); Undo must leave it
        {
          planId: 4,
          date: later,
          typeId: 1,
          previousMealId: 14,
          newMeal: { date: later, typeId: 1, mealId: 24, mealName: 'Granola' },
        },
      ],
    },
  });
  mockedApi.unhideMeal.mockResolvedValue({ preferences: prefs });
  mockedApi.upsertSlot.mockResolvedValue({ date: tomorrow, typeId: 2, mealId: 12 });
  render(
    <MemoryRouter>
      <WeekPlans />
    </MemoryRouter>,
  );

  expect(await screen.findByText('Set your food preferences →')).toBeInTheDocument();
  await waitFor(() => expect(cardNames()).toHaveLength(6));
  // Tomorrow's lunch
  fireEvent.click(screen.getAllByRole('button', { name: 'Not for me' })[1]);

  await waitFor(() =>
    expect(cardNames()).toEqual([
      'Avocado Toast',
      'Lentil Soup',
      'Paneer Curry',
      'Granola',
      'Bean Wrap',
      'Veggie Pasta',
    ]),
  );
  expect(mockedApi.hideMeal).toHaveBeenCalledWith(12);
  expect(mockedAxios.post).not.toHaveBeenCalledWith('/plans/replace-meal', expect.anything());
  expect(screen.getByRole('status')).toHaveTextContent("We won't suggest Tofu Salad again");

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(cardNames()).toEqual([
      'Avocado Toast',
      'Tofu Salad',
      'Paneer Curry',
      'Oatmeal',
      'Tofu Salad',
      'Veggie Pasta',
    ]),
  );
  expect(mockedApi.unhideMeal).toHaveBeenCalledWith(12);
  expect(mockedApi.upsertSlot).toHaveBeenCalledTimes(2);
  expect(mockedApi.upsertSlot).toHaveBeenNthCalledWith(1, { date: tomorrow, typeId: 2, mealId: 12 });
  expect(mockedApi.upsertSlot).toHaveBeenNthCalledWith(2, { date: later, typeId: 2, mealId: 12 });
});

test('👎 on a draft meal repeated on two days replaces both, and Undo restores both', async () => {
  const DRAFT_WEEK: api.DraftPlan[] = [
    { date: tomorrow, typeId: 1, mealId: 11, mealName: 'Avocado Toast' },
    { date: tomorrow, typeId: 2, mealId: 12, mealName: 'Tofu Salad' },
    { date: tomorrow, typeId: 3, mealId: 13, mealName: 'Paneer Curry' },
    { date: later, typeId: 1, mealId: 14, mealName: 'Oatmeal' },
    { date: later, typeId: 2, mealId: 12, mealName: 'Tofu Salad' },
    { date: later, typeId: 3, mealId: 15, mealName: 'Veggie Pasta' },
  ];
  const picks = [
    { typeId: 2, mealId: 22, mealName: 'Lentil Soup' },
    { typeId: 2, mealId: null, noMatch: true },
  ];
  mockedAxios.get.mockResolvedValue({ data: [] });
  mockedAxios.post.mockImplementation(async (url: string) => {
    if (url === '/plans/weekly-preview') return { data: { draftPlans: DRAFT_WEEK } };
    if (url === '/plans/replace-meal') return { data: picks.shift() };
    return { data: {} };
  });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  mockedApi.unhideMeal.mockResolvedValue({ preferences: prefs });
  render(
    <MemoryRouter>
      <WeekPlans />
    </MemoryRouter>,
  );

  await waitFor(() => expect(cardNames()).toHaveLength(6));
  // Tomorrow's lunch
  fireEvent.click(screen.getAllByRole('button', { name: 'Not for me' })[1]);

  await waitFor(() =>
    expect(cardNames()).toEqual([
      'Avocado Toast',
      'Lentil Soup',
      'Paneer Curry',
      'Oatmeal',
      'Veggie Pasta',
    ]),
  );
  // The later repeat had nothing left: it is a no-match card, not Tofu Salad
  expect(screen.getByText('No meals match your preferences for lunch')).toBeInTheDocument();
  expect(mockedApi.hideMeal).toHaveBeenCalledTimes(1);
  expect(mockedAxios.post).toHaveBeenCalledWith('/plans/replace-meal', {
    typeId: 2,
    excludeMealId: 12,
  });
  expect(
    mockedAxios.post.mock.calls.filter(([url]) => url === '/plans/replace-meal'),
  ).toHaveLength(2);
  expect(screen.getByRole('status')).toHaveTextContent("We won't suggest Tofu Salad again");

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  await waitFor(() =>
    expect(cardNames()).toEqual([
      'Avocado Toast',
      'Tofu Salad',
      'Paneer Curry',
      'Oatmeal',
      'Tofu Salad',
      'Veggie Pasta',
    ]),
  );
  expect(mockedApi.unhideMeal).toHaveBeenCalledWith(12);
  expect(mockedApi.upsertSlot).not.toHaveBeenCalled();
  // A draft is restored locally, not reloaded from saved plans
  expect(mockedAxios.get).toHaveBeenCalledTimes(1);
});

test('a date missing a meal type shows a no-match card for it', async () => {
  mockedAxios.get.mockResolvedValue({ data: SAVED.filter((_, i) => i !== 0) });
  render(
    <MemoryRouter>
      <WeekPlans />
    </MemoryRouter>,
  );

  expect(
    await screen.findByText('No meals match your preferences for breakfast'),
  ).toBeInTheDocument();
  expect(cardNames()).toHaveLength(5);
});

test('with the flag off a missing meal type renders no no-match card', async () => {
  usePreferencesStore.setState({ options: { ...options, enabled: false } });
  mockedAxios.get.mockResolvedValue({ data: SAVED.filter((_, i) => i !== 0) });
  render(
    <MemoryRouter>
      <WeekPlans />
    </MemoryRouter>,
  );

  await waitFor(() => expect(cardNames()).toHaveLength(5));
  expect(screen.queryByText(/No meals match/)).not.toBeInTheDocument();
});

const previewWith = (draftPlans: api.DraftPlan[]) => {
  mockedAxios.get.mockResolvedValue({ data: [] });
  mockedAxios.post.mockImplementation(async (url: string) =>
    url === '/plans/weekly-preview' ? { data: { draftPlans } } : { data: {} },
  );
};

const getSaveButtonOnceReady = async () => {
  jest.useFakeTimers();
  render(
    <MemoryRouter>
      <WeekPlans />
    </MemoryRouter>,
  );
  await screen.findAllByText(/No meals match your preferences/);
  // Save unlocks 3 s after a fresh draft
  act(() => {
    jest.advanceTimersByTime(3000);
  });
  jest.useRealTimers();
  return screen.getByRole('button', { name: /Save This Week's Plan/ });
};

test('saving the week skips no-match slots', async () => {
  previewWith([
    { date: tomorrow, typeId: 1, mealId: null, noMatch: true },
    { date: tomorrow, typeId: 2, mealId: 12, mealName: 'Tofu Salad' },
    { date: tomorrow, typeId: 3, mealId: 13, mealName: 'Paneer Curry' },
  ]);
  const saveButton = await getSaveButtonOnceReady();

  expect(saveButton).toBeEnabled();
  fireEvent.click(saveButton);

  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/plans/weekly-commit', {
      plans: [
        { date: tomorrow, typeId: 2, mealId: 12, userId: 1 },
        { date: tomorrow, typeId: 3, mealId: 13, userId: 1 },
      ],
    }),
  );
  expect(await screen.findByText('Week Saved!')).toBeInTheDocument();
});

test('saving is disabled when every slot of the week is no-match', async () => {
  previewWith(
    [1, 2, 3].map((typeId) => ({ date: tomorrow, typeId, mealId: null, noMatch: true })),
  );
  const saveButton = await getSaveButtonOnceReady();

  expect(saveButton).toBeDisabled();
});
