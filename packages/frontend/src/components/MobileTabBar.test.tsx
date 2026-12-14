import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MobileTabBar from './MobileTabBar';
import { useCurrentUserStore } from '../store/useCurrentUserStore';

beforeEach(() =>
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'Jessica', roles: [] } as any,
  }),
);

const renderBar = () =>
  render(
    <MemoryRouter initialEntries={['/home/today']}>
      <MobileTabBar onLogout={() => {}} />
    </MemoryRouter>,
  );

test('three tabs link to the main pages', () => {
  renderBar();
  expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute(
    'href',
    '/home/today',
  );
  expect(screen.getByRole('link', { name: 'Week' })).toHaveAttribute(
    'href',
    '/home/wkplans',
  );
  expect(screen.getByRole('link', { name: 'Dishes' })).toHaveAttribute(
    'href',
    '/home/mymeals',
  );
});

test('Me opens a sheet with History and the account links', async () => {
  renderBar();
  fireEvent.click(screen.getByRole('button', { name: 'Me' }));
  expect(await screen.findByRole('link', { name: 'History' })).toHaveAttribute(
    'href',
    '/home/userplans',
  );
  expect(screen.getByRole('link', { name: 'Profile' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
});
