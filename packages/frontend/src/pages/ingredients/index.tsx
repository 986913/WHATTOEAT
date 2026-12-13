import { useEffect, useState } from 'react';
import axios from '../../utils/axios';
import Table from 'react-bootstrap/Table';
import Button from 'react-bootstrap/Button';
import PageHeader from '../../components/PageHeader';
import AppToast from '../../components/AppToast';
import IngredientModal from './IngredientModal';
import { useToast } from '../../hooks/useToast';
import ConfirmModal from '../../components/ConfirmModal';
import { isAxiosError } from 'axios';
import Form from 'react-bootstrap/Form';
import Badge from 'react-bootstrap/Badge';
import type { FoodTag } from '../../api/preferences';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';
import { usePreferencesStore } from '../../store/usePreferencesStore';

export default function Ingredients() {
  const { toast, success, error } = useToast();

  const [ingredients, setIngredients] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);

  const [editing, setEditing] = useState<any>(null);
  const [name, setName] = useState('');
  const [tags, setTags] = useState<FoodTag[]>([]);
  // null = user has not chosen; the default depends on the review queue
  const [filter, setFilter] = useState<string | null>(null);

  const isAdmin = useCurrentUserStore((s) =>
    !!s.currentUser?.roles.some((r) => r.roleName === 'admin'),
  );
  const tagOptions = usePreferencesStore((s) => s.options?.tags) ?? [];

  const [deleteTarget, setDeleteTarget] = useState<any>(null);

  const fetchAll = async () => {
    try {
      const res = await axios.get('/ingredients');
      setIngredients(res.data || []);
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Fetch Ingredients failed ❌, reason: ${msg}`);
      } else {
        error('❌ Unexpected error');
      }
      console.error('Error fetching ingredients:', msg);
      setIngredients([]);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTags([]);
    setShowModal(true);
  };

  const openEdit = (ing: any) => {
    setEditing(ing);
    setName(ing.name);
    setTags(ing.tags ?? []);
    setShowModal(true);
  };

  const save = async () => {
    if (editing) {
      try {
        await axios.put(`/ingredients/${editing.id}`, { name, tags });
        success('Ingredient updated successfully ✏️');
      } catch (err: any) {
        const msg =
          err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
        if (isAxiosError(err)) {
          error(`Updating Ingredients failed ❌, reason: ${msg}`);
        } else {
          error('❌ Unexpected error');
        }
        console.error('Error Updating ingredient:', msg);
      }
    } else {
      try {
        await axios.post('/ingredients', { name, tags });
        success('Ingredient created successfully ✅');
      } catch (err: any) {
        const msg =
          err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
        if (isAxiosError(err)) {
          error(`Creating Ingredients failed ❌, reason: ${msg}`);
        } else {
          error('❌ Unexpected error');
        }
        console.error('Error Creating ingredient:', msg);
      }
    }

    setShowModal(false);
    fetchAll();
  };

  const confirmDelete = async () => {
    try {
      await axios.delete(`/ingredients/${deleteTarget.id}`);
      success('Ingredient deleted successfully 🗑️');
      setDeleteTarget(null);
      fetchAll();
    } catch (err: any) {
      const msg =
        err.response?.data?.mysqlErrMsg || err?.response?.data?.errorMessage;
      if (isAxiosError(err)) {
        error(`Delete Ingredients failed ❌, reason: ${msg}`);
      } else {
        error('❌ Unexpected error');
      }
      console.error('Error deleting ingredient:', msg);
    }
  };

  const needsReviewCount = ingredients.filter((i) => !i.reviewedAt).length;
  const effectiveFilter =
    filter ?? (isAdmin && needsReviewCount > 0 ? 'review' : 'all');
  const visible = ingredients.filter((ing) => {
    const t: FoodTag[] = ing.tags ?? [];
    if (effectiveFilter === 'all') return true;
    if (effectiveFilter === 'review') return !ing.reviewedAt;
    if (effectiveFilter === 'none') return t.length === 0;
    return t.includes(effectiveFilter as FoodTag);
  });
  const tagLabel = (v: FoodTag) => {
    const o = tagOptions.find((x) => x.value === v);
    return o ? `${o.emoji} ${o.label}` : v;
  };

  return (
    <div className='page'>
      <PageHeader
        title='Ingredients'
        action={
          <Button variant='success' onClick={openCreate}>
            + Create Ingredient
          </Button>
        }
      />

      <Form.Select
        aria-label='Filter ingredients'
        className='mb-3'
        style={{ maxWidth: 260 }}
        value={effectiveFilter}
        onChange={(e) => setFilter(e.target.value)}
      >
        <option value='all'>All</option>
        {isAdmin && (
          <option value='review'>Needs review ({needsReviewCount})</option>
        )}
        <option value='none'>No tags</option>
        {tagOptions.map((t) => (
          <option key={t.value} value={t.value}>
            {t.emoji} {t.label}
          </option>
        ))}
      </Form.Select>

      <div className='table-wrapper'>
        <Table hover bordered>
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Tags</th>
              {isAdmin && <th style={{ width: '180px' }}>Action</th>}
            </tr>
          </thead>

          <tbody>
            {visible.map((ing) => (
              <tr key={ing.id}>
                <td>{ing.id}</td>
                <td>
                  {ing.name}
                  {isAdmin && !ing.reviewedAt && (
                    <Badge bg='warning' text='dark' className='ms-2'>
                      Needs review
                    </Badge>
                  )}
                </td>
                <td>
                  {(ing.tags ?? []).map((t: FoodTag) => (
                    <Badge key={t} bg='light' text='dark' className='me-1 border'>
                      {tagLabel(t)}
                    </Badge>
                  ))}
                </td>
                {isAdmin && (
                  <td>
                    <Button size='sm' onClick={() => openEdit(ing)}>
                      Edit
                    </Button>{' '}
                    <Button
                      size='sm'
                      variant='danger'
                      onClick={() => setDeleteTarget(ing)}
                    >
                      Delete
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      {/* Modal */}
      <IngredientModal
        show={showModal}
        name={name}
        setName={setName}
        tags={tags}
        setTags={setTags}
        tagOptions={tagOptions}
        isAdmin={isAdmin}
        editing={editing}
        onClose={() => setShowModal(false)}
        onSave={save}
      />

      {/* Delete Confirm */}
      <ConfirmModal
        show={!!deleteTarget}
        title='Delete Ingredient'
        message='Are you sure you want to delete this ingredient ?'
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <AppToast {...toast} />
    </div>
  );
}
