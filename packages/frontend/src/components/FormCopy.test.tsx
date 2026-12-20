import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MealFormModal from './MealFormModal';
import PlanAroundDialog from './PlanAroundDialog';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { PreferenceOptions, PreferencesView } from '../api/preferences';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const options: PreferenceOptions = {
  dietTypes: [],
  tags: [{ value: 'beef', emoji: '🐄', label: 'Beef' }],
  cuisines: [],
};
const prefs: PreferencesView = {
  dietType: 'none',
  avoidTags: ['beef'],
  hiddenMeals: [],
  cuisines: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};
const ingredientOptions = [
  { id: 1, name: 'Beef', tags: ['beef'] },
  { id: 2, name: 'Rice', tags: [] },
];

const renderForm = (
  ids: number[],
  onSubmit = jest.fn(),
  extra: Partial<Parameters<typeof MealFormModal>[0]> = {},
) =>
  render(
    <MealFormModal
      show
      title='Create Meal'
      submitText='Create'
      isSubmitDisabled={false}
      onHide={jest.fn()}
      onSubmit={onSubmit}
      name='Stew'
      setName={jest.fn()}
      videoUrl=''
      setVideoUrl={jest.fn()}
      imageUrl=''
      setImageUrl={jest.fn()}
      selectedTypes={['dinner']}
      setSelectedTypes={jest.fn()}
      ingredientOptions={ingredientOptions}
      selectedIngredientIds={ids}
      setSelectedIngredientIds={jest.fn()}
      ingredientSearch=''
      setIngredientSearch={jest.fn()}
      creating={false}
      onCreateIngredient={jest.fn()}
      cuisine={null}
      setCuisine={jest.fn()}
      mealPrep={false}
      setMealPrep={jest.fn()}
      {...extra}
    />,
  );

const warning =
  "Contains Beef, which you avoid. This dish won't appear in your suggestions.";

describe('MealFormModal avoid warning', () => {
  beforeEach(() =>
    usePreferencesStore.setState({ options, prefs, loaded: true }),
  );

  test('shows exact copy and keeps Save enabled', async () => {
    const onSubmit = jest.fn();
    renderForm([1, 2], onSubmit);
    expect(screen.getByText(warning)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Create' });
    expect(save).toBeEnabled();
    await userEvent.click(save);
    expect(onSubmit).toHaveBeenCalled();
  });

  test('hidden when nothing avoided', () => {
    renderForm([2]);
    expect(screen.queryByText(/which you avoid/)).toBeNull();
  });
});

describe('PlanAroundDialog', () => {
  beforeEach(() =>
    usePreferencesStore.setState({ options, prefs, loaded: true }),
  );

  test('planning works with empty text; hint and placeholder shown', async () => {
    const onGenerate = jest.fn();
    render(
      <PlanAroundDialog
        isLoading={false}
        onGenerate={onGenerate}
        onClose={jest.fn()}
      />,
    );
    expect(
      screen.getByText(
        'Your food preferences always apply. Add anything for this week, in any language.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        'e.g. lighter this week, more fish, 20-minute dinners',
      ),
    ).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'Plan my week' });
    expect(btn).toBeEnabled();
    await userEvent.click(btn);
    expect(onGenerate).toHaveBeenCalledWith('');
  });
});

describe('MealFormModal cuisine', () => {
  beforeEach(() =>
    usePreferencesStore.setState({
      options: {
        ...options,
        cuisines: [{ value: 'thai', emoji: '🍜', label: 'Thai' }],
      },
      prefs,
      loaded: true,
    }),
  );

  test('lists Not set, the cuisines and Other, and reports a choice', () => {
    const setCuisine = jest.fn();
    renderForm([1], jest.fn(), { setCuisine });
    const select = screen.getByLabelText('Cuisine');
    expect(select).toHaveValue('');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Not set', 'Thai', 'Other']);
    fireEvent.change(select, { target: { value: 'thai' } });
    expect(setCuisine).toHaveBeenLastCalledWith('thai');
  });

  test('Not set reports null', () => {
    const setCuisine = jest.fn();
    renderForm([1], jest.fn(), { cuisine: 'thai', setCuisine });
    expect(screen.getByLabelText('Cuisine')).toHaveValue('thai');
    fireEvent.change(screen.getByLabelText('Cuisine'), {
      target: { value: '' },
    });
    expect(setCuisine).toHaveBeenLastCalledWith(null);
  });
});
