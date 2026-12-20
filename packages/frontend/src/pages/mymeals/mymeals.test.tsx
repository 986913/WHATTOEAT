import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import MyMeals from './index';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));
const mocked = axios as jest.Mocked<typeof axios>;

const MEALS = [
  {
    id: 7,
    name: 'Mapo tofu',
    imageUrl: 'https://x/mapo.jpg',
    videoUrl: '',
    types: [{ id: 3, name: 'dinner' }],
    ingredients: [{ id: 1, name: 'tofu' }],
    cuisine: 'chinese',
  },
  {
    id: 8,
    name: 'grandma noodles',
    imageUrl: '',
    videoUrl: '',
    types: [
      { id: 2, name: 'lunch' },
      { id: 3, name: 'dinner' },
    ],
    ingredients: [{ id: 2, name: 'noodles' }],
    cuisine: null,
  },
];
const INGREDIENTS = [
  { id: 1, name: 'tofu' },
  { id: 2, name: 'noodles' },
];

const serve = (meals = MEALS) => {
  mocked.get.mockImplementation(async (url: string) =>
    url === '/ingredients'
      ? { data: INGREDIENTS }
      : { data: { meals, mealsTotalCount: meals.length } },
  );
  mocked.post.mockImplementation(async (url: string, body: any) =>
    url === '/ingredients'
      ? { data: { id: 50, name: body.name } }
      : { data: { id: 9 } },
  );
  mocked.put.mockResolvedValue({ data: {} });
  mocked.delete.mockResolvedValue({ data: {} });
};

const rows = () =>
  Array.from(document.querySelectorAll('.dish-row')).map(
    (r) => r.querySelector('.dish-row-name')?.textContent,
  );

const asAdmin = () =>
  useCurrentUserStore.setState({
    currentUser: {
      id: 1,
      username: 'u',
      roles: [{ roleName: 'admin' }],
    } as any,
  });

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'u', roles: [] } as any,
  });
});

test('title, add form and the list', async () => {
  serve();
  render(<MyMeals />);
  expect(
    screen.getByRole('heading', { level: 1, name: 'My dishes' }),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Dishes you add join your shuffles.'),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('region', { name: 'Add a dish' }),
  ).toBeInTheDocument();
  expect(await screen.findByText('Your dishes · 2')).toBeInTheDocument();
  expect(rows()).toEqual(['Mapo tofu', 'grandma noodles']);
  expect(mocked.get).toHaveBeenCalledWith('/meals/me', {
    params: { page: 1, limit: 200 },
  });
});

test('rows show the types in words', async () => {
  serve();
  render(<MyMeals />);
  expect(await screen.findByText('Lunch · Dinner')).toBeInTheDocument();
});

test('adding a dish posts it, puts it first and toasts', async () => {
  serve();
  render(<MyMeals />);
  await screen.findByText('Your dishes · 2');
  fireEvent.change(screen.getByLabelText('Dish name'), {
    target: { value: 'Tomato egg' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Lunch' }));
  const ing = screen.getByLabelText('Add an ingredient');
  fireEvent.change(ing, { target: { value: 'tofu' } });
  await act(async () => {
    fireEvent.keyDown(ing, { key: 'Enter' });
  });
  // every field is required when adding, links included
  const add = screen.getByRole('button', { name: 'Add dish' });
  expect(add).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Photo link'), {
    target: { value: 'https://x/egg.jpg' },
  });
  fireEvent.change(screen.getByLabelText('Video link'), {
    target: { value: 'https://youtu.be/egg' },
  });
  await act(async () => {
    fireEvent.click(add);
  });
  expect(mocked.post).toHaveBeenCalledWith('/meals/me', {
    name: 'Tomato egg',
    videoUrl: 'https://youtu.be/egg',
    imageUrl: 'https://x/egg.jpg',
    types: ['lunch'],
    ingredientIds: [1],
    cuisine: null,
  });
  // non-admins never send mealPrep, and never see the checkbox
  expect(mocked.post.mock.calls[0][1]).not.toHaveProperty('mealPrep');
  expect(screen.queryByLabelText('Meal prep friendly')).toBeNull();
  expect(rows()[0]).toBe('Tomato egg');
  expect(screen.getByText('Your dishes · 3')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent(
    "Added · it'll show up in your shuffles",
  );
});

test('a dish without a photo shows its letter', async () => {
  serve();
  render(<MyMeals />);
  await screen.findByText('Your dishes · 2');
  const noodles = screen.getByRole('button', { name: /grandma noodles/ });
  expect(noodles.querySelector('.dish-letter')).toHaveTextContent('G');
});

test('tapping a dish opens it for editing; Save changes sends PUT', async () => {
  serve();
  render(<MyMeals />);
  fireEvent.click(await screen.findByRole('button', { name: /Mapo tofu/ }));
  const drawer = await screen.findByRole('dialog');
  const save = within(drawer).getByRole('button', { name: 'Save changes' });
  expect(save).toBeDisabled();
  fireEvent.change(within(drawer).getByLabelText('Dish name'), {
    target: { value: 'Mapo tofu (spicy)' },
  });
  await act(async () => {
    fireEvent.click(save);
  });
  expect(mocked.put).toHaveBeenCalledWith('/meals/me/7', {
    name: 'Mapo tofu (spicy)',
    videoUrl: '',
    imageUrl: 'https://x/mapo.jpg',
    types: ['dinner'],
    ingredientIds: [1],
    cuisine: 'chinese',
  });
  expect(mocked.put.mock.calls[0][1]).not.toHaveProperty('mealPrep');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(rows()[0]).toBe('Mapo tofu (spicy)');
});

test('Delete dish asks first, then removes the row', async () => {
  serve();
  render(<MyMeals />);
  fireEvent.click(await screen.findByRole('button', { name: /Mapo tofu/ }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete dish',
    }),
  );
  expect(mocked.delete).not.toHaveBeenCalled();
  // Deleting a dish removes it from saved weeks too (plans cascade)
  expect(
    screen.getByText(/also be removed from the weeks you've planned/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/keep it/)).toBeNull();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  });
  expect(mocked.delete).toHaveBeenCalledWith('/meals/me/7');
  await waitFor(() => expect(rows()).toEqual(['grandma noodles']));
});

test('a failed delete keeps the dish and shows the error', async () => {
  serve();
  mocked.delete.mockRejectedValue(new Error('in use'));
  render(<MyMeals />);
  fireEvent.click(await screen.findByRole('button', { name: /Mapo tofu/ }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete dish',
    }),
  );
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  });
  expect(rows()).toContain('Mapo tofu');
  expect(await screen.findByRole('alert')).toBeInTheDocument();
});

test('no emoji, filters or page numbers', async () => {
  serve();
  const { container } = render(<MyMeals />);
  await screen.findByText('Your dishes · 2');
  expect(container.textContent).not.toMatch(/🍳|🥗|🍝|🍪|🍽/);
  expect(container.querySelector('.pagination')).toBeNull();
  expect(container.querySelector('.cm-filter-chip')).toBeNull();
});

test('what you type before your dishes load is kept', async () => {
  let finish!: () => void;
  const gate = new Promise<void>((r) => (finish = r));
  mocked.get.mockImplementation(async (url: string) => {
    await gate;
    return url === '/ingredients'
      ? { data: INGREDIENTS }
      : { data: { meals: [], mealsTotalCount: 0 } };
  });
  render(<MyMeals />);
  fireEvent.change(screen.getByLabelText('Dish name'), {
    target: { value: 'Congee' },
  });
  await act(async () => finish());
  await waitFor(() => expect(mocked.get).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText('Dish name')).toHaveValue('Congee');
});

test('sends cuisine when adding and editing a dish', async () => {
  usePreferencesStore.setState({
    options: {
      dietTypes: [],
      tags: [],
      cuisines: [
        { value: 'chinese', emoji: '🥟', label: 'Chinese' },
        { value: 'thai', emoji: '🍜', label: 'Thai' },
      ],
    },
  });
  serve();
  render(<MyMeals />);
  await screen.findByText('Your dishes · 2');

  // add
  fireEvent.change(screen.getByLabelText('Dish name'), {
    target: { value: 'Green curry' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  fireEvent.change(screen.getByLabelText('Cuisine'), {
    target: { value: 'thai' },
  });
  const ing = screen.getByLabelText('Add an ingredient');
  fireEvent.change(ing, { target: { value: 'tofu' } });
  await act(async () => {
    fireEvent.keyDown(ing, { key: 'Enter' });
  });
  fireEvent.change(screen.getByLabelText('Photo link'), {
    target: { value: 'https://x/curry.jpg' },
  });
  fireEvent.change(screen.getByLabelText('Video link'), {
    target: { value: 'https://youtu.be/curry' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(mocked.post).toHaveBeenCalledWith(
    '/meals/me',
    expect.objectContaining({ name: 'Green curry', cuisine: 'thai' }),
  );

  // edit: the saved cuisine is shown, and clearing it sends null
  fireEvent.click(screen.getByRole('button', { name: /Mapo tofu/ }));
  const drawer = await screen.findByRole('dialog');
  const select = within(drawer).getByLabelText('Cuisine');
  expect(select).toHaveValue('chinese');
  fireEvent.change(select, { target: { value: '' } });
  await act(async () => {
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));
  });
  expect(mocked.put).toHaveBeenCalledWith(
    '/meals/me/7',
    expect.objectContaining({ cuisine: null }),
  );

  // the list keeps the edited cuisine: reopening shows Not set
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: /Mapo tofu/ }));
  expect(
    within(await screen.findByRole('dialog')).getByLabelText('Cuisine'),
  ).toHaveValue('');
});

test('admins can flag a new dish as meal prep friendly', async () => {
  asAdmin();
  serve();
  render(<MyMeals />);
  await screen.findByText('Your dishes · 2');
  fireEvent.change(screen.getByLabelText('Dish name'), {
    target: { value: 'Chili' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  const ing = screen.getByLabelText('Add an ingredient');
  fireEvent.change(ing, { target: { value: 'tofu' } });
  await act(async () => {
    fireEvent.keyDown(ing, { key: 'Enter' });
  });
  fireEvent.change(screen.getByLabelText('Photo link'), {
    target: { value: 'https://x/chili.jpg' },
  });
  fireEvent.change(screen.getByLabelText('Video link'), {
    target: { value: 'https://youtu.be/chili' },
  });
  fireEvent.click(screen.getByLabelText('Meal prep friendly'));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(mocked.post).toHaveBeenCalledWith(
    '/meals/me',
    expect.objectContaining({ name: 'Chili', mealPrep: true }),
  );
});

test('admins see a saved dish as meal prep friendly and can untick it', async () => {
  asAdmin();
  serve([
    { ...MEALS[0], mealPrep: true },
    { ...MEALS[1], mealPrep: undefined } as any,
  ]);
  render(<MyMeals />);
  fireEvent.click(await screen.findByRole('button', { name: /Mapo tofu/ }));
  let drawer = await screen.findByRole('dialog');
  const box = within(drawer).getByLabelText('Meal prep friendly');
  expect(box).toBeChecked();
  fireEvent.click(box);
  await act(async () => {
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));
  });
  expect(mocked.put).toHaveBeenCalledWith(
    '/meals/me/7',
    expect.objectContaining({ mealPrep: false }),
  );

  // a dish that came back without the field loads as unticked
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: /grandma noodles/ }));
  drawer = await screen.findByRole('dialog');
  expect(within(drawer).getByLabelText('Meal prep friendly')).not.toBeChecked();
});
