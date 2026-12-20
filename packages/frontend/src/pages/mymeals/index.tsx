import '../../styles/pages/mymeals.css';
import { useCallback, useEffect, useState } from 'react';
import { Offcanvas } from 'react-bootstrap';
import axios from '../../utils/axios';
import AppToast from '../../components/AppToast';
import ConfirmModal from '../../components/ConfirmModal';
import DishForm, {
  EMPTY_DISH,
  type DishDraft,
  type Ingredient,
  type MealTypeName,
} from '../../components/DishForm';
import Button from '../../components/ui/Button';
import DishPhoto from '../../components/ui/DishPhoto';
import PageTitle from '../../components/ui/PageTitle';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { useToast } from '../../hooks/useToast';
import type { Cuisine } from '../../api/preferences';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { cuisineChoices } from '../../utils/preferences';

type Dish = {
  id: number;
  name: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  types: { id?: number; name: MealTypeName }[];
  ingredients: Ingredient[];
  cuisine?: Cuisine | null;
  /** only present for admins */
  mealPrep?: boolean;
};

const TYPE_ORDER: MealTypeName[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const typeWords = (d: Dish) =>
  [...d.types]
    .sort((a, b) => TYPE_ORDER.indexOf(a.name) - TYPE_ORDER.indexOf(b.name))
    .map((t) => t.name.charAt(0).toUpperCase() + t.name.slice(1))
    .join(' · ');

const toDraft = (d: Dish): DishDraft => ({
  name: d.name,
  types: d.types.map((t) => t.name),
  ingredients: d.ingredients.map((i) => ({ id: i.id, name: i.name })),
  imageUrl: d.imageUrl ?? '',
  videoUrl: d.videoUrl ?? '',
  cuisine: d.cuisine ?? null,
  mealPrep: d.mealPrep ?? false,
});

const toBody = (d: DishDraft, isAdmin: boolean) => ({
  name: d.name,
  videoUrl: d.videoUrl,
  imageUrl: d.imageUrl,
  types: d.types,
  ingredientIds: d.ingredients.map((i) => i.id),
  cuisine: d.cuisine,
  // the server ignores it for non-admins; they never send the key
  ...(isAdmin && { mealPrep: d.mealPrep }),
});

const fromDraft = (id: number, d: DishDraft): Dish => ({
  id,
  name: d.name,
  imageUrl: d.imageUrl,
  videoUrl: d.videoUrl,
  types: d.types.map((name) => ({ name })),
  ingredients: d.ingredients,
  cuisine: d.cuisine,
  mealPrep: d.mealPrep,
});

/** My dishes: add your own dish first; everything else is one tap away. */
export default function MyMeals() {
  const { toast, success, error } = useToast();
  const isMobile = useIsMobile();
  const isAdmin = useIsAdmin();
  const prefOptions = usePreferencesStore((s) => s.options);
  const cuisineOptions = prefOptions ? cuisineChoices(prefOptions) : [];
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    axios
      .get('/meals/me', { params: { page: 1, limit: 200 } })
      .then((res) => setDishes(res.data.meals || []))
      .catch(() => error('Failed to load your dishes'))
      .finally(() => setLoaded(true));
    axios
      .get('/ingredients')
      .then((res) => setIngredients(res.data || []))
      .catch(() => setIngredients([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createIngredient = useCallback(async (name: string) => {
    const res = await axios.post('/ingredients', { name });
    const ing: Ingredient = { id: res.data.id, name: res.data.name };
    setIngredients((prev) => [...prev, ing]);
    return ing;
  }, []);

  const add = async (d: DishDraft) => {
    try {
      const res = await axios.post('/meals/me', toBody(d, isAdmin));
      setDishes((prev) => [fromDraft(res.data?.id, d), ...prev]);
      success("Added · it'll show up in your shuffles");
    } catch (err) {
      error("Couldn't add the dish");
      throw err;
    }
  };

  const open = dishes.find((d) => d.id === openId) ?? null;

  const save = async (d: DishDraft) => {
    if (!open) return;
    try {
      await axios.put(`/meals/me/${open.id}`, toBody(d, isAdmin));
      setDishes((prev) =>
        prev.map((x) => (x.id === open.id ? fromDraft(open.id, d) : x)),
      );
      setOpenId(null);
      success('Saved');
    } catch (err) {
      error("Couldn't save the dish");
      throw err;
    }
  };

  const remove = async () => {
    if (!open) return;
    setConfirmDelete(false);
    try {
      await axios.delete(`/meals/me/${open.id}`);
      setDishes((prev) => prev.filter((x) => x.id !== open.id));
      setOpenId(null);
      success('Deleted');
    } catch {
      error("Couldn't delete the dish");
    }
  };

  return (
    <div className='dishes-page'>
      <PageTitle
        title='My dishes'
        status={<span>Dishes you add join your shuffles.</span>}
      />

      <section className='dishes-add' aria-labelledby='dishes-add-title'>
        <h2 id='dishes-add-title' className='dishes-h2'>
          Add a dish
        </h2>
        <DishForm
          cuisineOptions={cuisineOptions}
          initial={EMPTY_DISH}
          options={ingredients}
          createIngredient={createIngredient}
          submitLabel='Add dish'
          requireLinks
          showMealPrep={isAdmin}
          onSubmit={add}
          autoFocus={loaded && dishes.length === 0}
        />
      </section>

      {loaded && dishes.length > 0 && (
        <section className='dishes-list'>
          <h2 className='dishes-h2'>{`Your dishes · ${dishes.length}`}</h2>
          {dishes.map((d) => (
            <button
              key={d.id}
              type='button'
              className='dish-row'
              onClick={() => setOpenId(d.id)}
            >
              <DishPhoto
                className='dish-row-photo'
                url={d.imageUrl}
                name={d.name}
              />
              <span className='dish-row-text'>
                <span className='dish-row-name'>{d.name}</span>
                <span className='dish-row-types'>{typeWords(d)}</span>
              </span>
            </button>
          ))}
        </section>
      )}

      <Offcanvas
        show={open !== null}
        onHide={() => setOpenId(null)}
        placement={isMobile ? 'bottom' : 'end'}
        className='dish-drawer'
        aria-labelledby='dish-drawer-title'
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title id='dish-drawer-title' className='dishes-h2'>
            {open?.name}
          </Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          {open && (
            <DishForm
              cuisineOptions={cuisineOptions}
              key={open.id}
              initial={toDraft(open)}
              options={ingredients}
              createIngredient={createIngredient}
              submitLabel='Save changes'
              requireChange
              showMealPrep={isAdmin}
              onSubmit={save}
              footer={
                <Button
                  variant='quiet'
                  className='dish-delete'
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete dish
                </Button>
              }
            />
          )}
        </Offcanvas.Body>
      </Offcanvas>

      <ConfirmModal
        show={confirmDelete}
        title='Delete this dish?'
        message="It won't be suggested again, and it will also be removed from the weeks you've planned."
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
      <AppToast {...toast} />
    </div>
  );
}
