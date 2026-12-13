import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import Today from './index';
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

const today = dayjs().format('YYYY-MM-DD');

const options: api.PreferenceOptions = {
  enabled: true,
  dietTypes: [
    { value: 'none', emoji: '🍽️', label: 'No restrictions', caption: '', excludedTags: [] },
    { value: 'vegetarian', emoji: '🥗', label: 'Vegetarian', caption: '', excludedTags: [] },
  ],
  tags: [{ value: 'nuts', emoji: '🥜', label: 'Nuts' }],
};

const prefs: api.PreferencesView = {
  dietType: 'vegetarian',
  avoidTags: ['nuts'],
  avoidIngredients: [],
  hiddenMeals: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};
const prefsHidden: api.PreferencesView = {
  ...prefs,
  hiddenMeals: [{ id: 12, name: 'Tofu Salad', imageUrl: '' }],
};

const draft = (typeId: number, mealId: number, mealName: string): api.DraftPlan => ({
  date: today,
  typeId,
  mealId,
  mealName,
});
const noMatch = (typeId: number): api.DraftPlan => ({
  date: today,
  typeId,
  mealId: null,
  noMatch: true,
});
const savedRow = (typeId: number, id: number, name: string) => ({
  date: today,
  type: { id: typeId },
  meal: { id, name, ingredients: [] },
});

const DRAFT = [draft(1, 11, 'Avocado Toast'), draft(2, 12, 'Tofu Salad'), draft(3, 13, 'Paneer Curry')];
const SAVED = [savedRow(1, 11, 'Avocado Toast'), savedRow(2, 12, 'Tofu Salad'), savedRow(3, 13, 'Paneer Curry')];

/** Routes the page's GET/POST calls to canned responses. */
const serve = ({
  saved = [] as unknown[],
  preview = DRAFT,
  replace = {} as Partial<api.DraftPlan>,
}) => {
  mockedAxios.get.mockResolvedValue({ data: saved });
  mockedAxios.post.mockImplementation(async (url: string) => {
    if (url === '/plans/weekly-preview') return { data: { draftPlans: preview } };
    if (url === '/plans/replace-meal') return { data: replace };
    return { data: {} };
  });
};

const LocationState = () => {
  const location = useLocation();
  return <div data-testid='location-state'>{JSON.stringify(location.state)}</div>;
};

const renderPage = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/home/today', state }]}>
      <Today />
      <LocationState />
    </MemoryRouter>,
  );

/** Meal names on the cards (from the image alt text), breakfast → dinner. */
const cardNames = () =>
  screen.queryAllByRole('img').map((img) => img.getAttribute('alt'));

/** The 👎 buttons are in breakfast → dinner order. */
const hideButton = (typeId: number) =>
  screen.getAllByRole('button', { name: 'Not for me' })[typeId - 1];

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({ currentUser: { id: 1, username: 'u', roles: [] } });
  usePreferencesStore.setState({ options, prefs, loaded: true });
});

test('👎 on a draft lunch swaps it via replace-meal, and Undo restores it', async () => {
  serve({ replace: { typeId: 2, mealId: 22, mealName: 'Lentil Soup' } });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  mockedApi.unhideMeal.mockResolvedValue({ preferences: prefs });
  renderPage();

  expect(await screen.findByText(/Filtered for/)).toHaveTextContent(
    'Filtered for 🥗 Vegetarian · no nuts Edit',
  );
  fireEvent.click(hideButton(2));

  expect(await screen.findByText('Lentil Soup')).toBeInTheDocument();
  expect(cardNames()).toEqual(['Avocado Toast', 'Lentil Soup', 'Paneer Curry']);
  expect(mockedApi.hideMeal).toHaveBeenCalledWith(12);
  expect(mockedAxios.post).toHaveBeenCalledWith('/plans/replace-meal', {
    typeId: 2,
    excludeMealId: 12,
  });
  expect(usePreferencesStore.getState().prefs).toBe(prefsHidden);
  expect(screen.getByRole('status')).toHaveTextContent("We won't suggest Tofu Salad again");

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  await waitFor(() =>
    expect(cardNames()).toEqual(['Avocado Toast', 'Tofu Salad', 'Paneer Curry']),
  );
  expect(mockedApi.unhideMeal).toHaveBeenCalledWith(12);
  expect(mockedApi.upsertSlot).not.toHaveBeenCalled();
  expect(usePreferencesStore.getState().prefs).toBe(prefs);
  // A draft screen is not reloaded from saved plans
  expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('👎 on a draft lunch with nothing left shows the no-match card', async () => {
  serve({ replace: { typeId: 2, mealId: null, noMatch: true } });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));

  expect(
    await screen.findByText('No meals match your preferences for lunch'),
  ).toBeInTheDocument();
});

test('👎 on a saved slot applies the replacements, and Undo puts the old meal back', async () => {
  serve({ saved: SAVED });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: {
      replacedPlans: 1,
      removedPlans: 0,
      replacements: [
        {
          planId: 7,
          date: today,
          typeId: 2,
          previousMealId: 12,
          newMeal: draft(2, 22, 'Lentil Soup'),
        },
      ],
    },
  });
  mockedApi.unhideMeal.mockResolvedValue({ preferences: prefs });
  mockedApi.upsertSlot.mockResolvedValue(draft(2, 12, 'Tofu Salad'));
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));

  expect(await screen.findByText('Lentil Soup')).toBeInTheDocument();
  expect(cardNames()).toEqual(['Avocado Toast', 'Lentil Soup', 'Paneer Curry']);
  expect(mockedAxios.post).not.toHaveBeenCalledWith('/plans/replace-meal', expect.anything());
  expect(screen.getByText('Saved Plan')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  await waitFor(() =>
    expect(cardNames()).toEqual(['Avocado Toast', 'Tofu Salad', 'Paneer Curry']),
  );
  expect(mockedApi.upsertSlot).toHaveBeenCalledWith({ date: today, typeId: 2, mealId: 12 });
  expect(mockedApi.unhideMeal.mock.invocationCallOrder[0]).toBeLessThan(
    mockedApi.upsertSlot.mock.invocationCallOrder[0],
  );
  // Saved plans are reloaded after the slots are written back
  expect(mockedAxios.get).toHaveBeenCalledTimes(2);
  expect(mockedApi.upsertSlot.mock.invocationCallOrder[0]).toBeLessThan(
    mockedAxios.get.mock.invocationCallOrder[1],
  );
});

test('a saved slot whose replacement is removed becomes a no-match card', async () => {
  serve({ saved: SAVED });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: {
      replacedPlans: 0,
      removedPlans: 1,
      replacements: [
        { planId: 7, date: today, typeId: 2, previousMealId: 12, newMeal: null },
      ],
    },
  });
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));

  expect(
    await screen.findByText('No meals match your preferences for lunch'),
  ).toBeInTheDocument();
});

test('a failed 👎 shows the error toast and leaves the card unchanged', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  serve({});
  mockedApi.hideMeal.mockRejectedValue(new Error('boom'));
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));

  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to hide meal');
  expect(screen.getByText('Tofu Salad')).toBeInTheDocument();
  expect(hideButton(2)).toBeEnabled();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(consoleError).toHaveBeenCalledWith(new Error('boom'));
  consoleError.mockRestore();
});

test('a type missing from the saved plans renders a no-match card', async () => {
  serve({ saved: [SAVED[0], SAVED[2]] });
  renderPage();

  expect(
    await screen.findByText('No meals match your preferences for lunch'),
  ).toBeInTheDocument();
  expect(screen.getByText('Avocado Toast')).toBeInTheDocument();
  expect(screen.getByText('Paneer Curry')).toBeInTheDocument();
});

test('save skips no-match slots', async () => {
  serve({ preview: [noMatch(1), draft(2, 12, 'Tofu Salad'), draft(3, 13, 'Paneer Curry')] });
  renderPage();

  expect(
    await screen.findByText('No meals match your preferences for breakfast'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Save Today's Plan/ }));

  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/plans/weekly-commit', {
      plans: [
        { date: today, typeId: 2, mealId: 12, userId: 1 },
        { date: today, typeId: 3, mealId: 13, userId: 1 },
      ],
    }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent("Today's plan saved!");
});

test('save is disabled when all three slots are no-match', async () => {
  serve({ preview: [noMatch(1), noMatch(2), noMatch(3)] });
  renderPage();

  expect(
    await screen.findByText('No meals match your preferences for dinner'),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Save Today's Plan/ })).toBeDisabled();
});

test('shows the sync toast from onboarding once and clears the router state', async () => {
  serve({});
  renderPage({ syncCount: 3 });

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Updated 3 meals in your saved plans to match your preferences.',
  );
  await waitFor(() =>
    expect(screen.getByTestId('location-state')).toHaveTextContent('null'),
  );
});

test('no sync toast without a sync count', async () => {
  serve({});
  renderPage({ syncCount: 0 });

  await screen.findByText('Tofu Salad');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('with the flag off there is no pill and no 👎', async () => {
  usePreferencesStore.setState({ options: { ...options, enabled: false } });
  serve({});
  renderPage();

  await screen.findByText('Tofu Salad');
  expect(screen.queryByText(/Filtered for/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Not for me' })).not.toBeInTheDocument();
});

const savedLunchHidden = (): api.PreferencesWithSync => ({
  preferences: prefsHidden,
  sync: {
    replacedPlans: 1,
    removedPlans: 0,
    replacements: [
      { planId: 7, date: today, typeId: 2, previousMealId: 12, newMeal: draft(2, 22, 'Lentil Soup') },
    ],
  },
});

test('a failed Undo on a saved slot shows the error and reloads saved plans', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  serve({ saved: SAVED });
  mockedApi.hideMeal.mockResolvedValue(savedLunchHidden());
  mockedApi.unhideMeal.mockResolvedValue({ preferences: prefs });
  mockedApi.upsertSlot.mockRejectedValue(new Error('upsert failed'));
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));
  await screen.findByText('Lentil Soup');
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to undo');
  expect(mockedApi.unhideMeal).toHaveBeenCalledWith(12);
  // The screen is resynced with the server
  await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(cardNames()).toEqual(['Avocado Toast', 'Tofu Salad', 'Paneer Curry']),
  );
  expect(consoleError).toHaveBeenCalledWith(new Error('upsert failed'));
  consoleError.mockRestore();
});

test('switching a saved screen to a draft (shuffle) drops the Undo offer', async () => {
  serve({ saved: SAVED, replace: { typeId: 1, mealId: 31, mealName: 'Granola' } });
  mockedApi.hideMeal.mockResolvedValue(savedLunchHidden());
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));
  expect(await screen.findByRole('status')).toHaveTextContent("We won't suggest Tofu Salad again");

  fireEvent.click(screen.getAllByRole('button', { name: /Shuffle/ })[0]);

  expect(await screen.findByText('Granola')).toBeInTheDocument();
  expect(screen.getByText('Draft Preview')).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('saving a draft drops the Undo offer', async () => {
  serve({ replace: { typeId: 2, mealId: 22, mealName: 'Lentil Soup' } });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));
  expect(await screen.findByRole('status')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Save Today's Plan/ }));

  expect(await screen.findByText('Saved Plan')).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('a new draft (Shuffle All) drops the Undo offer', async () => {
  serve({ replace: { typeId: 2, mealId: 22, mealName: 'Lentil Soup' } });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));
  expect(await screen.findByRole('status')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Shuffle All Meals/ }));

  expect(await screen.findByRole('alert')).toHaveTextContent('New meals picked!');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('a draft 👎 does not apply sync.replacements to the other draft slots', async () => {
  serve({ replace: { typeId: 2, mealId: 22, mealName: 'Lentil Soup' } });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefsHidden,
    sync: {
      replacedPlans: 1,
      removedPlans: 0,
      // today's saved dinner (not on screen — the screen is a draft) was swapped
      replacements: [
        { planId: 9, date: today, typeId: 3, previousMealId: 12, newMeal: draft(3, 33, 'Mushroom Risotto') },
      ],
    },
  });
  renderPage();

  await screen.findByText('Tofu Salad');
  fireEvent.click(hideButton(2));

  expect(await screen.findByText('Lentil Soup')).toBeInTheDocument();
  expect(cardNames()).toEqual(['Avocado Toast', 'Lentil Soup', 'Paneer Curry']);
});

test('with the flag off a missing meal type renders no no-match card', async () => {
  usePreferencesStore.setState({ options: { ...options, enabled: false } });
  serve({ saved: [SAVED[0], SAVED[2]] });
  renderPage();

  await screen.findByText('Avocado Toast');
  expect(cardNames()).toEqual(['Avocado Toast', 'Paneer Curry']);
  expect(screen.queryByText(/No meals match/)).not.toBeInTheDocument();
});
