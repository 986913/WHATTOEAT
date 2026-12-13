import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MealFormModal from './MealFormModal';
import AiGenerateModal from './AiGenerateModal';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { PreferenceOptions, PreferencesView } from '../api/preferences';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const options: PreferenceOptions = {
  enabled: true,
  dietTypes: [],
  tags: [{ value: 'beef', emoji: '🐄', label: 'Beef' }],
};
const prefs: PreferencesView = {
  dietType: 'none',
  avoidTags: ['beef'],
  avoidIngredients: [],
  hiddenMeals: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};
const ingredientOptions = [
  { id: 1, name: 'Beef', tags: ['beef'] },
  { id: 2, name: 'Rice', tags: [] },
];

const renderForm = (ids: number[], onSubmit = jest.fn()) =>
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
    />,
  );

const warning =
  "Contains Beef, which you avoid. This dish won't appear in your suggestions.";

describe('MealFormModal avoid warning', () => {
  beforeEach(() => usePreferencesStore.setState({ options, prefs, loaded: true }));

  test('shows exact copy and keeps Save enabled', async () => {
    const onSubmit = jest.fn();
    renderForm([1, 2], onSubmit);
    expect(screen.getByText(warning)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Create' });
    expect(save).toBeEnabled();
    await userEvent.click(save);
    expect(onSubmit).toHaveBeenCalled();
  });

  test('hidden when nothing avoided or flag off', () => {
    const { unmount } = renderForm([2]);
    expect(screen.queryByText(/which you avoid/)).toBeNull();
    unmount();
    usePreferencesStore.setState({ options: { ...options, enabled: false } });
    renderForm([1]);
    expect(screen.queryByText(/which you avoid/)).toBeNull();
  });
});

describe('AiGenerateModal', () => {
  beforeEach(() => usePreferencesStore.setState({ options, prefs, loaded: true }));

  test('generate works with empty text; helper and placeholder shown', async () => {
    const onGenerate = jest.fn();
    render(<AiGenerateModal isLoading={false} onGenerate={onGenerate} onClose={jest.fn()} />);
    expect(
      screen.getByText(
        'Your saved preferences are always applied. Add anything extra for this week.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. lighter meals this week')).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /Generate/ });
    expect(btn).toBeEnabled();
    await userEvent.click(btn);
    expect(onGenerate).toHaveBeenCalledWith('');
  });

  test('helper hidden when flag off', () => {
    usePreferencesStore.setState({ options: { ...options, enabled: false } });
    render(<AiGenerateModal isLoading={false} onGenerate={jest.fn()} onClose={jest.fn()} />);
    expect(screen.queryByText(/saved preferences are always applied/)).toBeNull();
  });
});
