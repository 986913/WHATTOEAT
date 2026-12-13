import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SidebarNav from './SidebarNav';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const renderNav = () =>
  render(
    <MemoryRouter>
      <SidebarNav />
    </MemoryRouter>,
  );

test('SidebarNav shows My Preferences after My Dishes', () => {
  renderNav();
  const link = screen.getByText('My Preferences').closest('a');
  expect(link).toHaveAttribute('href', '/home/preferences');
  const dishes = screen.getByText('My Dishes').closest('a')!;
  expect(dishes.nextElementSibling).toBe(link);
});
