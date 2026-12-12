import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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
          <Route path='today' element={<div>Today</div>} />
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
  expect(screen.getByText('Today')).toBeInTheDocument();
  expect(screen.queryByText('Sign in')).toBeNull();
  warn.mockRestore();
});
