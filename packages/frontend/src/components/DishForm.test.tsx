import { act, fireEvent, render, screen, within } from '@testing-library/react';
import DishForm, { EMPTY_DISH, type DishDraft } from './DishForm';
import type { Cuisine } from '../api/preferences';

const OPTIONS = [
  { id: 1, name: 'tofu' },
  { id: 2, name: 'tomato' },
];
const CUISINES: { value: Cuisine; label: string }[] = [
  { value: 'chinese', label: 'Chinese' },
  { value: 'thai', label: 'Thai' },
  { value: 'other', label: 'Other' },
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
      cuisineOptions={CUISINES}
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
    screen.getByRole('button', { name: '+ Photo or video link' }),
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
    cuisine: null,
    mealPrep: false,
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
    cuisine: null,
    mealPrep: false,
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
    cuisineOptions: CUISINES,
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

const typeLink = (label: 'Photo link' | 'Video link', v: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

test('requireLinks: links are shown up front, not folded', () => {
  setup({ requireLinks: true });
  expect(screen.getByLabelText('Photo link')).toBeInTheDocument();
  expect(screen.getByLabelText('Video link')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Photo or video link/ }),
  ).toBeNull();
});

test('requireLinks: Add dish waits for the photo and video links too', async () => {
  const { onSubmit } = setup({ requireLinks: true });
  const add = screen.getByRole('button', { name: 'Add dish' });
  typeName('Mapo tofu');
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  await addIngredient('tofu');
  expect(add).toBeDisabled();
  typeLink('Photo link', 'https://img.example.com/mapo.jpg');
  expect(add).toBeDisabled();
  typeLink('Video link', '   ');
  expect(add).toBeDisabled();
  typeLink('Video link', ' https://youtu.be/mapo ');
  expect(add).toBeEnabled();

  await act(async () => {
    fireEvent.click(add);
  });
  expect(onSubmit).toHaveBeenCalledWith({
    name: 'Mapo tofu',
    types: ['dinner'],
    ingredients: [{ id: 1, name: 'tofu' }],
    imageUrl: 'https://img.example.com/mapo.jpg',
    videoUrl: 'https://youtu.be/mapo',
    cuisine: null,
    mealPrep: false,
  });
  // reset for the next dish, links still visible
  expect(screen.getByLabelText('Photo link')).toHaveValue('');
  expect(screen.getByLabelText('Video link')).toHaveValue('');
});

test('submits the chosen cuisine', async () => {
  const { onSubmit } = setup();
  typeName('Pad thai');
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  const select = screen.getByLabelText('Cuisine');
  expect(select).toHaveValue('');
  expect(
    within(select)
      .getAllByRole('option')
      .map((o) => o.textContent),
  ).toEqual(['Not set', 'Chinese', 'Thai', 'Other']);
  fireEvent.change(select, { target: { value: 'thai' } });
  await addIngredient('tofu');
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ cuisine: 'thai' }),
  );
  // add mode starts the next dish from Not set again
  expect(screen.getByLabelText('Cuisine')).toHaveValue('');
});

test('Not set submits null, and a cuisine change alone enables Save in edit mode', async () => {
  const initial: DishDraft = {
    name: 'Mapo tofu',
    types: ['dinner'],
    ingredients: [{ id: 1, name: 'tofu' }],
    imageUrl: '',
    videoUrl: '',
    cuisine: 'chinese',
    mealPrep: false,
  };
  const { onSubmit } = setup({
    initial,
    submitLabel: 'Save changes',
    requireChange: true,
  });
  const save = screen.getByRole('button', { name: 'Save changes' });
  expect(screen.getByLabelText('Cuisine')).toHaveValue('chinese');
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Cuisine'), {
    target: { value: '' },
  });
  expect(save).toBeEnabled();
  await act(async () => {
    fireEvent.click(save);
  });
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ cuisine: null }),
  );
});

test('hides the meal prep checkbox by default', () => {
  setup();
  expect(screen.queryByLabelText('Meal prep friendly')).toBeNull();
});

test('admins can tick meal prep and it is submitted', async () => {
  const { onSubmit } = setup({ showMealPrep: true });
  typeName('Chili');
  fireEvent.click(screen.getByRole('button', { name: 'Dinner' }));
  await addIngredient('tofu');
  fireEvent.click(screen.getByLabelText('Meal prep friendly'));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add dish' }));
  });
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'Chili', mealPrep: true }),
  );
});

test('editing a dish loads its mealPrep', async () => {
  const initial: DishDraft = {
    name: 'Chili',
    types: ['dinner'],
    ingredients: [{ id: 1, name: 'tofu' }],
    imageUrl: '',
    videoUrl: '',
    cuisine: null,
    mealPrep: true,
  };
  const { onSubmit } = setup({
    initial,
    showMealPrep: true,
    submitLabel: 'Save changes',
    requireChange: true,
  });
  const box = screen.getByLabelText('Meal prep friendly');
  expect(box).toBeChecked();
  const save = screen.getByRole('button', { name: 'Save changes' });
  expect(save).toBeDisabled();
  fireEvent.click(box);
  expect(save).toBeEnabled();
  await act(async () => {
    fireEvent.click(save);
  });
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ mealPrep: false }),
  );
});
