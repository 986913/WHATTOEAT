import { useEffect, useState } from 'react';
import '../../styles/pages/meals.css';
import { isAxiosError } from 'axios';
import axios from '../../utils/axios';
import { useToast } from '../../hooks/useToast';
import AppToast from '../../components/AppToast';
import ConfirmModal from '../../components/ConfirmModal';
import PageHeader from '../../components/PageHeader';
import AppPagination from '../../components/AppPagination';
import MealFormModal, { ALL_MEAL_TYPES } from '../../components/MealFormModal';
import MealThumb from '../../components/MealThumb';
import type { Cuisine } from '../../api/preferences';
import Table from 'react-bootstrap/Table';
import { Button } from 'react-bootstrap';

const DEFAULT_LIMIT = 10;

export default function Meals() {
  const { toast, success, error } = useToast();

  // ================= Filters =================
  const [typeInputVal, setTypeInputVal] = useState<string | undefined>();
  // keywordInputVal = 输入框里正在打的字; appliedKeyword = 最近一次点 Search/回车 提交的关键字
  // 翻页/刷新用 appliedKeyword, 避免没提交的半截关键字在翻页时被偷偷带上
  const [keywordInputVal, setKeywordInputVal] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  // 勾选 = 只看 meal prep friendly 的 meal; 勾选框改了立刻生效, 不用点 Search
  const [mealPrepOnly, setMealPrepOnly] = useState(false);

  // ================= Data =================
  const [meals, setMeals] = useState<any[]>([]);

  // ================= Pagination =================
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [limit] = useState(DEFAULT_LIMIT);

  const totalPages = Math.ceil(totalCount / limit);
  const isFilterDirty =
    Boolean(typeInputVal) ||
    keywordInputVal.trim() !== '' ||
    appliedKeyword !== '' ||
    mealPrepOnly;

  // ================= Ingredient Options =================
  const [ingredientOptions, setIngredientOptions] = useState<any[]>([]);

  // ================= Create Modal =================
  const [showModal, setShowModal] = useState(false);

  const [mealName, setMealName] = useState('');
  const [mealVideoUrl, setMealVideoUrl] = useState('');
  const [mealImageUrl, setMealImageUrl] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedIngredientIds, setSelectedIngredientIds] = useState<number[]>(
    [],
  );
  const [ingredientSearch, setIngredientSearch] = useState('');
  const [creatingIngredient, setCreatingIngredient] = useState(false);
  const [cuisine, setCuisine] = useState<Cuisine | null>(null);
  const [mealPrep, setMealPrep] = useState(false);

  const isCreateFormValid =
    mealName.trim() !== '' &&
    selectedTypes.length > 0 &&
    selectedIngredientIds.length > 0;

  // ================= Edit Modal =================
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingMeal, setEditingMeal] = useState<any>(null);

  const [editMealName, setEditMealName] = useState('');
  const [editMealVideoUrl, setEditMealVideoUrl] = useState('');
  const [editMealImageUrl, setEditMealImageUrl] = useState('');
  const [editCuisine, setEditCuisine] = useState<Cuisine | null>(null);
  const [editMealPrep, setEditMealPrep] = useState(false);
  const [editTypes, setEditTypes] = useState<string[]>([]);
  const [editIngredientIds, setEditIngredientIds] = useState<number[]>([]);
  const [editIngredientSearch, setEditIngredientSearch] = useState('');
  const [creatingEditIngredient, setCreatingEditIngredient] = useState(false);

  const isEditFormValid =
    editMealName.trim() !== '' &&
    editTypes.length > 0 &&
    editIngredientIds.length > 0;

  // ================= Delete Modal =================
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedMeal, setSelectedMeal] = useState<any>(null);

  /* ===================================================== */
  /* ================= Fetch Meals ======================== */
  /* ===================================================== */
  const fetchMeals = async (
    page: number,
    type?: string,
    keyword?: string,
    mealPrep = false,
  ) => {
    const params: any = { page, limit };
    if (type) params.type = type;
    const kw = keyword?.trim();
    if (kw) params.keyword = kw;
    if (mealPrep) params.mealPrep = true;

    try {
      const res = await axios.get('/meals', { params });
      setMeals(res.data.meals || []);
      setTotalCount(res.data.mealsTotalCount || 0);
      setCurrentPage(res.data.currPage || page);
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Fetch Meal failed, reason: ${msg}`);
      } else {
        error('Unexpected error');
      }
      console.error('Error fetching meals:', msg);
      setMeals([]);
      setTotalCount(0);
    }
  };

  /* ===================================================== */
  /* ================= Fetch Ingredients ================== */
  /* ===================================================== */
  const fetchIngredients = async () => {
    try {
      const res = await axios.get('/ingredients');
      setIngredientOptions(res.data || []);
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Fetch Ingredients failed, reason: ${msg}`);
      } else {
        error('Unexpected error');
      }
      console.error('Error fetching ingredients:', msg);
      setIngredientOptions([]);
    }
  };

  useEffect(() => {
    fetchMeals(currentPage, typeInputVal, appliedKeyword, mealPrepOnly);
    // eslint-disable-next-line
  }, [currentPage]);

  useEffect(() => {
    fetchIngredients();
  }, []);

  /* ===================================================== */
  /* ================= Search ============================= */
  /* ===================================================== */
  const handleSearch = () => {
    const kw = keywordInputVal.trim();
    setAppliedKeyword(kw);
    setCurrentPage(1);
    // 显式调用: 若已在第 1 页, setCurrentPage(1) 不会触发 effect
    fetchMeals(1, typeInputVal, kw, mealPrepOnly);
  };

  const handleMealPrepToggle = (checked: boolean) => {
    setMealPrepOnly(checked);
    // 不在第 1 页时, setCurrentPage(1) 会触发 effect 去拉; 已在第 1 页时才需要显式拉
    if (currentPage === 1) {
      fetchMeals(1, typeInputVal, appliedKeyword, checked);
    } else {
      setCurrentPage(1);
    }
  };

  /* ===================================================== */
  /* ================= Create Ingredient ================== */
  /* ===================================================== */
  const handleCreateIngredient = async () => {
    if (!ingredientSearch.trim()) return;
    try {
      setCreatingIngredient(true);
      const res = await axios.post('/ingredients', {
        name: ingredientSearch.trim(),
      });
      const newIngredient = res.data;
      setIngredientOptions((prev) => [...prev, newIngredient]);
      setSelectedIngredientIds((prev) => [...prev, newIngredient.id]);
      setIngredientSearch('');
    } finally {
      setCreatingIngredient(false);
    }
  };

  const handleCreateIngredientInEdit = async () => {
    if (!editIngredientSearch.trim()) return;
    try {
      setCreatingEditIngredient(true);
      const res = await axios.post('/ingredients', {
        name: editIngredientSearch.trim(),
      });
      const newIngredient = res.data;
      setIngredientOptions((prev) => [...prev, newIngredient]);
      setEditIngredientIds((prev) => [...prev, newIngredient.id]);
      setEditIngredientSearch('');
    } finally {
      setCreatingEditIngredient(false);
    }
  };

  /* ===================================================== */
  /* ================= Create Meal ======================== */
  /* ===================================================== */
  const handleCreateMeal = async () => {
    try {
      await axios.post('/meals', {
        name: mealName,
        videoUrl: mealVideoUrl,
        imageUrl: mealImageUrl,
        types: selectedTypes,
        ingredientIds: selectedIngredientIds,
        cuisine,
        mealPrep,
      });
      setShowModal(false);
      success('Meal created successfully ✅');
      setMealName('');
      setMealVideoUrl('');
      setMealImageUrl('');
      setSelectedTypes([]);
      setSelectedIngredientIds([]);
      setIngredientSearch('');
      setCuisine(null);
      setMealPrep(false);
      fetchMeals(1, typeInputVal, appliedKeyword, mealPrepOnly);
    } catch (err: any) {
      console.error(err);
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Meal created failed, reason: ${msg}`);
      } else {
        error('Unexpected error');
      }
    }
  };

  /* ===================================================== */
  /* ================= Edit Meal ========================== */
  /* ===================================================== */
  const openEditModal = (meal: any) => {
    setEditingMeal(meal);
    setEditMealName(meal.name);
    setEditMealVideoUrl(meal.videoUrl || '');
    setEditMealImageUrl(meal.imageUrl || '');
    setEditCuisine(meal.cuisine ?? null);
    setEditMealPrep(meal.mealPrep ?? false);
    setEditTypes(meal.types?.map((t: any) => t.name) || []);
    setEditIngredientIds(meal.ingredients?.map((i: any) => i.id) || []);
    setEditIngredientSearch('');
    setShowEditModal(true);
  };

  const handleUpdateMeal = async () => {
    try {
      await axios.put(`/meals/${editingMeal.id}`, {
        name: editMealName,
        videoUrl: editMealVideoUrl,
        imageUrl: editMealImageUrl,
        types: editTypes,
        ingredientIds: editIngredientIds,
        cuisine: editCuisine,
        mealPrep: editMealPrep,
      });
      setShowEditModal(false);
      success('Meal updated successfully ✏️');
      fetchMeals(currentPage, typeInputVal, appliedKeyword, mealPrepOnly);
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Update Meal failed, reason: ${msg}`);
      } else {
        error('Unexpected error');
      }
      console.error('Error Updating Meal:', msg);
    }
  };

  /* ===================================================== */
  /* ================= Delete Meal ======================== */
  /* ===================================================== */
  const openDeleteModal = (meal: any) => {
    setSelectedMeal(meal);
    setShowDeleteModal(true);
  };

  const handleDeleteMeal = async () => {
    try {
      await axios.delete(`/meals/${selectedMeal.id}`);
      setShowDeleteModal(false);
      success('Meal deleted successfully 🗑️');
      fetchMeals(currentPage, typeInputVal, appliedKeyword, mealPrepOnly);
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Delete Meal failed, reason: ${msg}`);
      } else {
        error('Unexpected error');
      }
      console.error('Error Deleting Meal:', msg);
    }
  };

  /* ===================================================== */
  /* ================= Render ============================= */
  /* ===================================================== */
  return (
    <div className='page'>
      <PageHeader
        title='Meals'
        action={
          <Button variant='success' onClick={() => setShowModal(true)}>
            + Create Meal
          </Button>
        }
      />

      {/* ================= Filters ================= */}
      <div className='filters-bar'>
        <div className='filters-left'>
          <input
            type='text'
            className='filter-input'
            placeholder='Search meal name…'
            aria-label='Search meal name'
            maxLength={50}
            value={keywordInputVal}
            onChange={(e) => setKeywordInputVal(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: 中文输入法选词时按回车不应触发搜索
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                handleSearch();
              }
            }}
          />
          <select
            className='filter-select'
            value={typeInputVal ?? ''}
            onChange={(e) => {
              const val = e.target.value;
              setTypeInputVal(val === '' ? undefined : val);
              setCurrentPage(1);
            }}
          >
            <option value=''>All Types</option>
            {ALL_MEAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>

          <label className='filter-checkbox'>
            <input
              type='checkbox'
              checked={mealPrepOnly}
              onChange={(e) => handleMealPrepToggle(e.target.checked)}
            />
            Meal prep friendly
          </label>

          <button
            className={`btn-search ${isFilterDirty ? 'active' : 'disabled'}`}
            disabled={!isFilterDirty}
            onClick={handleSearch}
          >
            Search
          </button>
        </div>

        <button
          className={`btn-clear ${isFilterDirty ? 'active' : 'disabled'}`}
          disabled={!isFilterDirty}
          onClick={() => {
            setTypeInputVal(undefined);
            setKeywordInputVal('');
            setAppliedKeyword('');
            setMealPrepOnly(false);
            setCurrentPage(1);
            fetchMeals(1);
          }}
        >
          Clear All Filters
        </button>
      </div>

      {/* ================= Table ================= */}
      <Table striped bordered hover className='meals-table'>
        <thead>
          <tr>
            <th>#</th>
            <th>Image</th>
            <th>Name</th>
            <th>URL</th>
            <th>Types</th>
            <th>Ingredients</th>
            <th>Creator</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {meals.length === 0 && (
            <tr>
              <td colSpan={8} className='text-center text-muted'>
                {typeInputVal || appliedKeyword || mealPrepOnly
                  ? 'No meals match your search'
                  : 'No meals yet'}
              </td>
            </tr>
          )}
          {meals.map((meal, index) => (
            <tr key={meal.id}>
              <td>{(currentPage - 1) * limit + index + 1}</td>
              <td>
                {/* key resets the broken state when the URL is edited */}
                <MealThumb key={meal.imageUrl} url={meal.imageUrl} name={meal.name} />
              </td>
              <td>{meal.name}</td>

              <td>
                {meal.videoUrl ? (
                  <a href={meal.videoUrl} target='_blank' rel='noreferrer'>
                    Link
                  </a>
                ) : (
                  '-'
                )}
              </td>

              <td>{meal.types?.map((t: any) => t.name).join(', ')}</td>
              <td>{meal.ingredients?.map((i: any) => i.name).join(', ')}</td>
              <td>
                {meal.creator
                  ? <><i className='fa-solid fa-user' style={{ color: '#0d6efd', marginRight: 6 }} />{meal.creator.username}</>
                  : 'System'}
              </td>

              <td>
                <Button size='sm' onClick={() => openEditModal(meal)}>
                  Edit
                </Button>{' '}
                <Button
                  size='sm'
                  variant='danger'
                  onClick={() => openDeleteModal(meal)}
                >
                  Delete
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <AppPagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {/* ================= Create Modal ================= */}
      <MealFormModal
        show={showModal}
        title='Create Meal'
        submitText='Create'
        isSubmitDisabled={!isCreateFormValid}
        onHide={() => setShowModal(false)}
        onSubmit={handleCreateMeal}
        name={mealName}
        setName={setMealName}
        videoUrl={mealVideoUrl}
        setVideoUrl={setMealVideoUrl}
        imageUrl={mealImageUrl}
        setImageUrl={setMealImageUrl}
        selectedTypes={selectedTypes}
        setSelectedTypes={setSelectedTypes}
        ingredientOptions={ingredientOptions}
        selectedIngredientIds={selectedIngredientIds}
        setSelectedIngredientIds={setSelectedIngredientIds}
        ingredientSearch={ingredientSearch}
        setIngredientSearch={setIngredientSearch}
        creating={creatingIngredient}
        onCreateIngredient={handleCreateIngredient}
        cuisine={cuisine}
        setCuisine={setCuisine}
        mealPrep={mealPrep}
        setMealPrep={setMealPrep}
      />

      {/* ================= Edit Modal ================= */}
      <MealFormModal
        show={showEditModal}
        title='Edit Meal'
        submitText='Save Changes'
        isSubmitDisabled={!isEditFormValid}
        onHide={() => setShowEditModal(false)}
        onSubmit={handleUpdateMeal}
        name={editMealName}
        setName={setEditMealName}
        videoUrl={editMealVideoUrl}
        setVideoUrl={setEditMealVideoUrl}
        imageUrl={editMealImageUrl}
        setImageUrl={setEditMealImageUrl}
        selectedTypes={editTypes}
        setSelectedTypes={setEditTypes}
        ingredientOptions={ingredientOptions}
        selectedIngredientIds={editIngredientIds}
        setSelectedIngredientIds={setEditIngredientIds}
        ingredientSearch={editIngredientSearch}
        setIngredientSearch={setEditIngredientSearch}
        creating={creatingEditIngredient}
        onCreateIngredient={handleCreateIngredientInEdit}
        cuisine={editCuisine}
        setCuisine={setEditCuisine}
        mealPrep={editMealPrep}
        setMealPrep={setEditMealPrep}
      />

      {/* ================= Delete Modal ================= */}
      <ConfirmModal
        show={!!showDeleteModal}
        title='Delete Meal'
        message='Are you sure you want to delete this meal ?'
        onCancel={() => setSelectedMeal(null)}
        onConfirm={handleDeleteMeal}
      />

      <AppToast {...toast} />
    </div>
  );
}
