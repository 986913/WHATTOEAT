import '../styles/components/UndoToast.css';
import { useEffect, useRef, type ReactNode } from 'react';

const AUTO_HIDE_MS = 5000;

/** Dark, bottom-centre toast with an Undo action. Auto-hides after 5 s. */
export default function UndoToast({
  show,
  message,
  onUndo,
  onClose,
}: {
  show: boolean;
  message: ReactNode;
  onUndo: () => void;
  onClose: () => void;
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // A new message (a new offer) restarts the timer
  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(() => onCloseRef.current(), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [show, message]);

  if (!show) return null;

  return (
    <div className='undo-toast' role='status' aria-live='polite'>
      <span>{message}</span>
      <button type='button' className='undo-toast-btn' onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}
