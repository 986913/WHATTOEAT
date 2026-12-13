import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Ingredients from './index';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';
import type { PreferenceOptions } from '../../api/preferences';

jest.mock('axios', () => ({ __esModule: true, default: { isAxiosError: () => false } }));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='status'>{message}</div> : null,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const options: PreferenceOptions = {
  enabled: true,
  dietTypes: [],
  tags: [
    { value: 'pork', emoji: '🐷', label: 'Pork' },
    { value: 'dairy', emoji: '🥛', label: 'Dairy' },
  ],
};

const rows = [
  { id: 1, name: 'Bacon', tags: [], reviewedAt: null },
  { id: 2, name: 'Ham', tags: ['pork'], reviewedAt: '2026-12-01T00:00:00Z' },
  { id: 3, name: 'Rice', tags: [], reviewedAt: '2026-12-01T00:00:00Z' },
  { id: 4, name: 'Milk', tags: ['dairy'], reviewedAt: '2026-12-01T00:00:00Z' },
];

const setUser = (roleName: string) =>
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'u', roles: [{ id: 1, roleName }] },
  });

const bodyRows = () =>
  screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1].textContent);

beforeEach(() => {
  jest.resetAllMocks();
  mockedAxios.get.mockResolvedValue({ data: rows });
  mockedAxios.put.mockResolvedValue({ data: {} });
  mockedAxios.post.mockResolvedValue({ data: {} });
  usePreferencesStore.setState({ options, prefs: null, loaded: true });
});

test('admin: tags column, review badge, default Needs review filter', async () => {
  setUser('admin');
  render(<Ingredients />);
  await screen.findByText('Bacon');
  const select = screen.getByLabelText('Filter ingredients');
  expect(select).toHaveValue('review');
  expect(screen.getByRole('option', { name: 'Needs review (1)' })).toBeInTheDocument();
  expect(bodyRows()).toEqual(['BaconNeeds review']);

  await userEvent.selectOptions(select, 'all');
  expect(screen.getByText('🐷 Pork', { selector: 'span' })).toBeInTheDocument();
  expect(screen.getAllByText('Needs review').length).toBe(1);
  expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(4);
});

test('filters by No tags and by a tag', async () => {
  setUser('admin');
  render(<Ingredients />);
  await screen.findByText('Bacon');
  const select = screen.getByLabelText('Filter ingredients');
  await userEvent.selectOptions(select, 'none');
  expect(bodyRows()).toEqual(['BaconNeeds review', 'Rice']);
  await userEvent.selectOptions(select, 'dairy');
  expect(bodyRows()).toEqual(['Milk']);
});

test('non-admin: defaults to All, no Edit/Delete, no review UI', async () => {
  setUser('user');
  render(<Ingredients />);
  const select = await screen.findByLabelText('Filter ingredients');
  await waitFor(() => expect(screen.getByText('Rice')).toBeInTheDocument());
  expect(select).toHaveValue('all');
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  expect(screen.queryByText('Needs review')).toBeNull();
  expect(screen.queryByRole('option', { name: /Needs review/ })).toBeNull();
  expect(screen.getByText('🥛 Dairy', { selector: 'span' })).toBeInTheDocument();
});

test('modal sends name and tags on update, with reviewed hint', async () => {
  setUser('admin');
  render(<Ingredients />);
  await screen.findByText('Bacon');
  await userEvent.selectOptions(screen.getByLabelText('Filter ingredients'), 'all');
  await userEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
  expect(screen.getByText('Saving marks this ingredient as reviewed.')).toBeInTheDocument();
  expect(screen.getByLabelText('🐷 Pork')).toBeChecked();
  await userEvent.click(screen.getByLabelText('🥛 Dairy'));
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(mockedAxios.put).toHaveBeenCalledWith('/ingredients/2', {
      name: 'Ham',
      tags: ['pork', 'dairy'],
    }),
  );
  expect(await screen.findByRole('status')).toHaveTextContent('Ingredient updated');
});

test('modal sends name and tags on create (admin)', async () => {
  setUser('admin');
  render(<Ingredients />);
  await screen.findByText('Bacon');
  await userEvent.click(screen.getByRole('button', { name: '+ Create Ingredient' }));
  await userEvent.type(screen.getByRole('textbox'), 'Lard');
  await userEvent.click(screen.getByLabelText('🐷 Pork'));
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/ingredients', {
      name: 'Lard',
      tags: ['pork'],
    }),
  );
  expect(await screen.findByRole('status')).toHaveTextContent('Ingredient created');
});

test('non-admin: the create modal has no Tags checkboxes', async () => {
  setUser('user');
  render(<Ingredients />);
  await screen.findByText('Rice');
  await userEvent.click(screen.getByRole('button', { name: '+ Create Ingredient' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).queryByText('Tags')).toBeNull();
  expect(within(dialog).getByText('Name')).toBeInTheDocument();
  expect(screen.queryByLabelText('🐷 Pork')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByText('Saving marks this ingredient as reviewed.')).toBeNull();
  await userEvent.type(screen.getByRole('textbox'), 'Lard');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/ingredients', {
      name: 'Lard',
      tags: [],
    }),
  );
  expect(await screen.findByRole('status')).toHaveTextContent('Ingredient created');
});
