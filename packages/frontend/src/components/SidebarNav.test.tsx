import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SidebarNav from './SidebarNav';
import { useCurrentUserStore } from '../store/useCurrentUserStore';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const renderNav = () =>
  render(
    <MemoryRouter>
      <SidebarNav onLogout={() => {}} />
    </MemoryRouter>,
  );

const setUser = (roles: string[]) =>
  useCurrentUserStore.setState({
    currentUser: {
      id: 1,
      username: 'Jessica',
      roles: roles.map((roleName, id) => ({ id, roleName })),
    } as any,
  });

test('primary links point at the four main pages', () => {
  setUser([]);
  renderNav();
  const href = (name: string) =>
    screen.getByRole('link', { name }).getAttribute('href');
  expect(href('Today')).toBe('/home/today');
  expect(href('This week')).toBe('/home/wkplans');
  expect(href('History')).toBe('/home/userplans');
  expect(href('My dishes')).toBe('/home/mymeals');
});

test('preferences live in the user menu, not the sidebar links', () => {
  setUser([]);
  renderNav();
  expect(screen.queryByRole('link', { name: /preferences/i })).toBeNull();
});

test('no admin group for a regular user', () => {
  setUser([]);
  renderNav();
  expect(screen.queryByText('Admin')).toBeNull();
});

test('admin group for an admin', () => {
  setUser(['admin']);
  renderNav();
  expect(screen.getByText('Admin')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'All Users' })).toHaveAttribute(
    'href',
    '/home/users',
  );
});
