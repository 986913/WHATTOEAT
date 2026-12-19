import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Onboarding from './index';
import * as api from '../../api/preferences';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('../../api/preferences');
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedAxios = axios as jest.Mocked<typeof axios>;

const options: api.PreferenceOptions = {
  dietTypes: [
    {
      value: 'none',
      emoji: '🍽️',
      label: 'No restrictions',
      caption: 'Show me everything',
      excludedTags: [],
    },
    {
      value: 'vegetarian',
      emoji: '🥗',
      label: 'Vegetarian',
      caption: 'No meat, poultry or seafood',
      excludedTags: [],
    },
  ],
  tags: [{ value: 'nuts', emoji: '🥜', label: 'Nuts' }],
  cuisines: [],
};
const prefs = (done: string | null): api.PreferencesView => ({
  dietType: 'none',
  avoidTags: [],
  hiddenMeals: [],
  cuisines: [],
  onboardingCompletedAt: done,
});

const Today = () => {
  const loc = useLocation();
  return <div>Today page {JSON.stringify(loc.state)}</div>;
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/onboarding']}>
      <Routes>
        <Route path='/onboarding' element={<Onboarding />} />
        <Route path='/home/today' element={<Today />} />
        <Route path='/signin' element={<div>Sign in</div>} />
      </Routes>
    </MemoryRouter>,
  );

const setStore = (done: string | null) =>
  usePreferencesStore.setState({
    options,
    prefs: prefs(done),
    loaded: true,
    load: jest.fn().mockResolvedValue(undefined),
  });

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.setItem('access_token', 't');
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'ming', roles: [] },
  });
  mockedAxios.get.mockResolvedValue({ data: [] });
  mockedApi.previewCount.mockResolvedValue({
    total: 9,
    byType: { 1: 3, 2: 3, 3: 3 },
  });
});

afterEach(() => {
  jest.useRealTimers();
  localStorage.clear();
});

const saved = {
  preferences: prefs('2026-12-12T00:00:00Z'),
  sync: { replacedPlans: 2, removedPlans: 1, replacements: [] },
};

test('redirects to /home/today when onboarding is not needed', async () => {
  setStore('2026-01-01T00:00:00Z');
  renderPage();
  expect(await screen.findByText(/Today page/)).toBeInTheDocument();
});

test('Skip for now saves defaults with completeOnboarding and navigates to Today with syncCount', async () => {
  setStore(null);
  mockedApi.savePreferences.mockResolvedValue(saved);
  renderPage();
  expect(screen.getByText('Hi ming. How do you eat?')).toBeInTheDocument();
  userEvent.click(screen.getByText('Skip for now'));
  await waitFor(() =>
    expect(mockedApi.savePreferences).toHaveBeenCalledWith(
      { dietType: 'none', avoidTags: [] },
      true,
    ),
  );
  expect(
    await screen.findByText('Today page {"syncCount":3}'),
  ).toBeInTheDocument();
});

test('Start planning saves the draft (Vegetarian + Nuts)', async () => {
  setStore(null);
  mockedApi.savePreferences.mockResolvedValue(saved);
  renderPage();
  userEvent.click(screen.getByText('Vegetarian'));
  userEvent.click(screen.getByText('Continue'));
  expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
  userEvent.click(screen.getByText(/Nuts/));
  userEvent.click(screen.getByText('Start planning'));
  await waitFor(() =>
    expect(mockedApi.savePreferences).toHaveBeenCalledWith(
      { dietType: 'vegetarian', avoidTags: ['nuts'] },
      true,
    ),
  );
  expect(await screen.findByText(/Today page/)).toBeInTheDocument();
});

test('shows the no-match warning when a type has 0 meals', async () => {
  jest.useFakeTimers();
  setStore(null);
  mockedApi.previewCount.mockResolvedValue({
    total: 4,
    byType: { 1: 0, 2: 2, 3: 2 },
  });
  renderPage();
  userEvent.click(screen.getByText('Continue'));
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  expect(
    await screen.findByText('✓ 4 meals match your preferences'),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      'No breakfast meals match — you can add your own dishes later.',
    ),
  ).toBeInTheDocument();
});

test('step 1 uses the new wordmark, no emoji, and one accent action', () => {
  setStore(null);
  const { container } = renderPage();
  expect(screen.getByLabelText('MealDice')).toBeInTheDocument();
  expect(container).not.toHaveTextContent(/🎲|👋|🥗|🍽️/);
  const primaries = container.querySelectorAll('.btn-primary-ink');
  expect(primaries).toHaveLength(1);
  expect(primaries[0]).toHaveTextContent('Continue');
});
