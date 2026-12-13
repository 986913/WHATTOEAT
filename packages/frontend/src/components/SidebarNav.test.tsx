import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SidebarNav from './SidebarNav';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { PreferenceOptions } from '../api/preferences';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const opts = (enabled: boolean): PreferenceOptions => ({
  enabled,
  dietTypes: [],
  tags: [],
});

const renderNav = () =>
  render(
    <MemoryRouter>
      <SidebarNav />
    </MemoryRouter>,
  );

test('SidebarNav hides My Preferences when the flag is off', () => {
  usePreferencesStore.setState({ options: opts(false) });
  renderNav();
  expect(screen.getByText('My Dishes')).toBeInTheDocument();
  expect(screen.queryByText('My Preferences')).not.toBeInTheDocument();
});

test('SidebarNav shows My Preferences after My Dishes when the flag is on', () => {
  usePreferencesStore.setState({ options: opts(true) });
  renderNav();
  const link = screen.getByText('My Preferences').closest('a');
  expect(link).toHaveAttribute('href', '/home/preferences');
  const dishes = screen.getByText('My Dishes').closest('a')!;
  expect(dishes.nextElementSibling).toBe(link);
});
