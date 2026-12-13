import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import DefaultLayout from './default';
import axios from '../utils/axios';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { PreferenceOptions, PreferencesView } from '../api/preferences';

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../components/SidebarNav', () => () => <div />);
jest.mock('../components/HeaderNav', () => () => <div />);

const mockedAxios = axios as jest.Mocked<typeof axios>;
const options = { enabled: true, dietTypes: [], tags: [] } as PreferenceOptions;
const prefs = (done: string | null) =>
  ({ onboardingCompletedAt: done }) as PreferencesView;

const renderLayout = () =>
  render(
    <MemoryRouter initialEntries={['/home/today']}>
      <Routes>
        <Route path='/home' element={<DefaultLayout />}>
          <Route
            path='today'
            element={
              <div>
                Today <Link to='/home/other'>go</Link>
              </div>
            }
          />
          <Route path='other' element={<div>Other</div>} />
        </Route>
        <Route path='/onboarding' element={<div>Onboarding</div>} />
        <Route path='/signin' element={<div>Sign in</div>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.setItem('access_token', 't');
  mockedAxios.get.mockResolvedValue({ data: { id: 1, username: 'u', roles: [] } });
});
afterEach(() => localStorage.clear());

test('navigates to /onboarding when onboarding is needed', async () => {
  usePreferencesStore.setState({
    load: async () => {
      usePreferencesStore.setState({ options, prefs: prefs(null), loaded: true });
    },
  });
  renderLayout();
  expect(await screen.findByText('Onboarding')).toBeInTheDocument();
});

test('does not navigate to /signin when load() rejects', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  usePreferencesStore.setState({
    options: null,
    prefs: null,
    load: jest.fn().mockRejectedValue(new Error('boom')),
  });
  renderLayout();
  await waitFor(() => expect(warn).toHaveBeenCalled());
  expect(screen.getByText(/Today/)).toBeInTheDocument();
  expect(screen.queryByText('Sign in')).toBeNull();
  warn.mockRestore();
});

test('does not reload preferences on in-layout navigation', async () => {
  const load = jest.fn().mockResolvedValue(undefined);
  usePreferencesStore.setState({
    options: { ...options, enabled: false },
    prefs: prefs(null),
    loaded: true,
    load,
  });
  renderLayout();
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText('go'));
  expect(await screen.findByText('Other')).toBeInTheDocument();
  await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledTimes(2));
  expect(load).toHaveBeenCalledTimes(1);
});

test('does not redirect when the feature flag is off', async () => {
  const load = jest.fn().mockResolvedValue(undefined);
  usePreferencesStore.setState({
    options: { ...options, enabled: false },
    prefs: prefs(null),
    loaded: true,
    load,
  });
  renderLayout();
  await waitFor(() => expect(load).toHaveBeenCalled());
  expect(screen.getByText(/Today/)).toBeInTheDocument();
  expect(screen.queryByText('Onboarding')).toBeNull();
});

test("logging out clears the previous user's preferences", async () => {
  mockedAxios.get.mockRejectedValue(new Error('401'));
  usePreferencesStore.setState({
    options,
    prefs: prefs('2026-12-01T00:00:00.000Z'),
    loaded: true,
    load: jest.fn().mockResolvedValue(undefined),
  });
  renderLayout();
  expect(await screen.findByText('Sign in')).toBeInTheDocument();
  const s = usePreferencesStore.getState();
  expect(s.options).toBeNull();
  expect(s.prefs).toBeNull();
  // So the next user's layout/onboarding loads afresh instead of skipping
  expect(s.loaded).toBe(false);
});
