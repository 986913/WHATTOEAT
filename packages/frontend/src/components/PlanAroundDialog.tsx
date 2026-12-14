import { useState } from 'react';
import Modal from 'react-bootstrap/Modal';
import Button from './ui/Button';

interface PlanAroundDialogProps {
  isLoading: boolean;
  onGenerate: (preference: string) => void;
  onClose: () => void;
}

/** "Plan around…": the user's wish for the week; the AI stays behind the scenes. */
export default function PlanAroundDialog({
  isLoading,
  onGenerate,
  onClose,
}: PlanAroundDialogProps) {
  const [preference, setPreference] = useState('');
  const submit = () => {
    if (!isLoading) onGenerate(preference.trim());
  };

  return (
    <Modal show onHide={onClose} centered className='plan-around'>
      <Modal.Header closeButton>
        <Modal.Title as='h2'>Plan around…</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className='plan-around-hint'>
          Your food preferences always apply. Add anything for this week, in any
          language.
        </p>
        <textarea
          className='plan-around-input'
          aria-label='What should this week be planned around?'
          placeholder='e.g. lighter this week, more fish, 20-minute dinners'
          value={preference}
          onChange={(e) => setPreference(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
          }}
          autoFocus
          disabled={isLoading}
        />
      </Modal.Body>
      <Modal.Footer>
        <Button variant='quiet' onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button variant='primary' onClick={submit} busy={isLoading}>
          Plan my week
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
