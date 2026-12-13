import { Modal, Button, Form } from 'react-bootstrap';
import type { FoodTag, PreferenceOptions } from '../../api/preferences';

interface IngredientModalProps {
  show: boolean;
  name: string;
  setName: (v: string) => void;
  tags: FoodTag[];
  setTags: (v: FoodTag[]) => void;
  tagOptions: PreferenceOptions['tags'];
  isAdmin: boolean;
  editing: unknown;
  onClose: () => void;
  onSave: () => void;
}

export default function IngredientModal({
  show,
  name,
  setName,
  tags,
  setTags,
  tagOptions,
  isAdmin,
  editing,
  onClose,
  onSave,
}: IngredientModalProps) {
  const toggle = (tag: FoodTag) =>
    setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);

  return (
    <Modal show={show} onHide={onClose}>
      <Modal.Header closeButton>
        <Modal.Title>
          {editing ? 'Edit Ingredient' : 'Create Ingredient'}
        </Modal.Title>
      </Modal.Header>

      <Modal.Body>
        <Form.Group className='mb-3'>
          <Form.Label>Name</Form.Label>
          <Form.Control
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Form.Group>

        {/* Tagging is admin-only; the server ignores tags from other users */}
        {isAdmin && (
          <>
            <Form.Group>
              <Form.Label>Tags</Form.Label>
              <div>
                {tagOptions.map((t) => (
                  <Form.Check
                    inline
                    key={t.value}
                    id={`ing-tag-${t.value}`}
                    type='checkbox'
                    label={`${t.emoji} ${t.label}`}
                    checked={tags.includes(t.value)}
                    onChange={() => toggle(t.value)}
                  />
                ))}
              </div>
            </Form.Group>

            <Form.Text className='text-muted d-block mt-3'>
              Saving marks this ingredient as reviewed.
            </Form.Text>
          </>
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button variant='secondary' onClick={onClose}>
          Cancel
        </Button>
        <Button variant='success' onClick={onSave}>
          Save
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
