import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Profile from './index';
import axios from '../../utils/axios';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
  isAxiosError: () => false,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { put: jest.fn() },
}));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const renderPage = () =>
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({
    currentUser: {
      id: 9,
      username: 'meryl',
      profile: { gender: '1', address: 'Seattle', photo: '' },
      roles: [{ id: 3, roleName: 'readonly' }],
    },
  });
});

test('profile is a plain form', () => {
  const { container } = renderPage();
  expect(
    screen.getByRole('heading', { level: 1, name: 'Profile' }),
  ).toBeInTheDocument();
  expect(container.querySelector('.card, .alert, .row')).toBeNull();
});

test('roles are read-only text', () => {
  renderPage();
  expect(screen.queryByLabelText('Roles')).toBeNull();
  expect(screen.getByText('readonly')).toBeInTheDocument();
});

test('a password mismatch is an inline error, not an alert box', async () => {
  const { container } = renderPage();
  await userEvent.type(screen.getByLabelText('New password'), 'abcd');
  await userEvent.type(screen.getByLabelText('Confirm password'), 'abce');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(container.querySelector('p.form-error')).toHaveTextContent(
    'Passwords do not match',
  );
  expect(mockedAxios.put).not.toHaveBeenCalled();
});

test('saving puts the profile and confirms with a toast', async () => {
  mockedAxios.put.mockResolvedValue({ data: {} });
  renderPage();
  const name = screen.getByLabelText('Username');
  await userEvent.clear(name);
  await userEvent.type(name, 'meryl2');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(mockedAxios.put).toHaveBeenCalledWith('/users/9', {
      username: 'meryl2',
      profile: { gender: '1', address: 'Seattle' },
    }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('Profile saved');
  expect(useCurrentUserStore.getState().currentUser?.username).toBe('meryl2');
});
