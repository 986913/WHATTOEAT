import { fireEvent, render, screen } from '@testing-library/react';
import MealFormModal from './MealFormModal';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const setup = (mealPrep: boolean) => {
  const setMealPrep = jest.fn();
  render(
    <MealFormModal
      show
      title='Edit Meal'
      submitText='Save Changes'
      isSubmitDisabled={false}
      onHide={jest.fn()}
      onSubmit={jest.fn()}
      name='Chili'
      setName={jest.fn()}
      videoUrl=''
      setVideoUrl={jest.fn()}
      imageUrl=''
      setImageUrl={jest.fn()}
      selectedTypes={['dinner']}
      setSelectedTypes={jest.fn()}
      ingredientOptions={[]}
      selectedIngredientIds={[1]}
      setSelectedIngredientIds={jest.fn()}
      ingredientSearch=''
      setIngredientSearch={jest.fn()}
      creating={false}
      onCreateIngredient={jest.fn()}
      cuisine={null}
      setCuisine={jest.fn()}
      mealPrep={mealPrep}
      setMealPrep={setMealPrep}
    />,
  );
  return { setMealPrep };
};

test('MealFormModal submits mealPrep', () => {
  const { setMealPrep } = setup(false);
  const box = screen.getByLabelText('Meal prep friendly');
  expect(box).not.toBeChecked();
  fireEvent.click(box);
  expect(setMealPrep).toHaveBeenCalledWith(true);
});

test('MealFormModal shows the saved mealPrep as ticked', () => {
  setup(true);
  expect(screen.getByLabelText('Meal prep friendly')).toBeChecked();
});
