import { act, fireEvent, render, screen } from '@testing-library/react';
import DishForm, { EMPTY_DISH, type DishDraft } from './DishForm';

const OPTIONS = [
  { id: 1, name: 'tofu' },
  { id: 2, name: 'tomato' },
];

const setup = (over: Partial<Parameters<typeof DishForm>[0]> = {}) => {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  const createIngredient = jest
    .fn()
    .mockImplementation(async (name: string) => ({ id: 99, name }));
  render(
    <DishForm
      initial={EMPTY_DISH}
      options={OPTIONS}
      createIngredient={createIngredient}
      submitLabel='Add dish'
      onSubmit={onSubmit}
      {...over}
    />,
  );
  return { onSubmit, createIngredient };
};

const typeName = (v: string) =>
  fireEvent.change(screen.getByLabelText('Dish name'), {
    target: { value: v },
  });
const addIngredient = async (v: string) => {
  const input = screen.getByLabelText('Add an ingredient');
  fireEvent.change(input, { target: { value: v } });
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter' });
  });
};

test('Add dish is disabled until name, a type and an ingredient are set', async () => {
  setup();
  const add = screen.getByRole('button', { name: 'Add dish' });
  expect(add).toBeDisabled();
  typeName('Mapo tofu');
  expect(add).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  expect(add).toBeDisabled();
  await addIngredient('tofu');
  expect(add).toBeEnabled();
});

test('type chips toggle and show their state', () => {
  setup();
  const dinner = screen.getByRole('button', { name: 'Dinner' });
  expect(dinner).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(dinner);
  expect(dinner).toHaveAttribute('aria-pressed', 'true');
  expect(
    screen.getAllByRole('button', { pressed: false }).map((b) => b.textContent),
  ).toEqual(expect.arrayContaining(['Breakfast', 'Lunch', 'Snack']));
});

test('enter picks an existing ingredient case-insensitively', async () => {
  const { createIngredient } = setup();
  await addIngredient('Tomato');
  expect(screen.getByText('tomato')).toBeInTheDocument();
  expect(createIngredient).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Add an ingredient')).toHaveValue('');
});

test('enter creates an unknown ingredient', async () => {
  const { createIngredient } = setup();
  await addIngredient('  Yuzu ');
  expect(createIngredient).toHaveBeenCalledWith('Yuzu');
  expect(
    screen.getByRole('button', { name: 'Remove Yuzu' }),
  ).toBeInTheDocument();
});

test('× removes an ingredient', async () => {
  setup();
  await addIngredient('tofu');
  fireEvent.click(screen.getByRole('button', { name: 'Remove tofu' }));
  expect(screen.queryByRole('button', { name: 'Remove tofu' })).toBeNull();
});

test('suggestions match by substring and add on click', async () => {
  const { createIngredient } = setup();
  fireEvent.change(screen.getByLabelText('Add an ingredient'), {
    target: { value: 'MAT' },
  });
  fireEvent.click(screen.getByRole('option', { name: 'tomato' }));
  expect(
    screen.getByRole('button', { name: 'Remove tomato' }),
  ).toBeInTheDocument();
  expect(createIngredient).not.toHaveBeenCalled();
});

test('links are folded until asked for', () => {
  setup();
  expect(screen.queryByLabelText('Photo link')).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: '+ Photo or video link (optional)' }),
  );
  expect(screen.getByLabelText('Photo link')).toBeInTheDocument();
  expect(screen.getByLabelText('Video link')).toBeInTheDocument();
});

test('links start open when the dish already has one', () => {
  setup({
    initial: { ...EMPTY_DISH, name: 'Pho', imageUrl: 'https://x/p.jpg' },
  });
  expect(screen.getByLabelText('Photo link')).toHaveValue('https://x/p.jpg');
});

test('submits the draft and resets in add mode', async () => {
  const { onSubmit } = setup();
  typeName('Mapo tofu');
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  await addIngredient('tofu');
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(onSubmit).toHaveBeenCalledWith({
    name: 'Mapo tofu',
    types: ['dinner'],
    ingredients: [{ id: 1, name: 'tofu' }],
    imageUrl: '',
    videoUrl: '',
  });
  expect(screen.getByLabelText('Dish name')).toHaveValue('');
});

test('a failed submit keeps what was typed', async () => {
  const onSubmit = jest.fn().mockRejectedValue(new Error('nope'));
  setup({ onSubmit });
  typeName('Mapo tofu');
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  await addIngredient('tofu');
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(screen.getByLabelText('Dish name')).toHaveValue('Mapo tofu');
});

test('edit mode: Save changes is disabled until something changes', () => {
  const initial: DishDraft = {
    name: 'Pho',
    types: ['lunch'],
    ingredients: [{ id: 1, name: 'tofu' }],
    imageUrl: '',
    videoUrl: '',
  };
  setup({ initial, submitLabel: 'Save changes', requireChange: true });
  const save = screen.getByRole('button', { name: 'Save changes' });
  expect(save).toBeDisabled();
  typeName('Pho bo');
  expect(save).toBeEnabled();
});

test('autoFocus turning on later focuses the name without a remount', () => {
  const props = {
    initial: EMPTY_DISH,
    options: OPTIONS,
    createIngredient: jest.fn(),
    submitLabel: 'Add dish',
    onSubmit: jest.fn(),
  };
  const { rerender } = render(<DishForm {...props} autoFocus={false} />);
  const name = screen.getByLabelText('Dish name');
  expect(name).not.toHaveFocus();
  rerender(<DishForm {...props} autoFocus />);
  expect(screen.getByLabelText('Dish name')).toBe(name);
  expect(name).toHaveFocus();
});

test('enter while an input method is composing does not add anything', async () => {
  const { createIngredient } = setup();
  const input = screen.getByLabelText('Add an ingredient');
  fireEvent.change(input, { target: { value: 'xian' } });
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  });
  expect(createIngredient).not.toHaveBeenCalled();
  expect(input).toHaveValue('xian');
});
