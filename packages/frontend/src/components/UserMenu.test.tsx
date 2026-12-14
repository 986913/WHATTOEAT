import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserMenu from './UserMenu';
import { useCurrentUserStore } from '../store/useCurrentUserStore';

beforeEach(() =>
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'Jessica', roles: [] } as any,
  }),
);

test('sidebar menu lists profile, preferences, feedback and signs out', async () => {
  const onLogout = jest.fn();
  render(
    <MemoryRouter>
      <UserMenu variant='sidebar' onLogout={onLogout} />
    </MemoryRouter>,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Jessica/ }));
  });
  expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute(
    'href',
    '/home/profile',
  );
  expect(screen.getByRole('link', { name: 'Preferences' })).toHaveAttribute(
    'href',
    '/home/preferences',
  );
  expect(screen.getByRole('link', { name: 'Feedback' })).toHaveAttribute(
    'href',
    '/home/feedback',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(onLogout).toHaveBeenCalledTimes(1);
});
