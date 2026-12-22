import { useCallback, useRef, useState } from 'react';

/**
 * Form error state for the auth pages. Every showError() gets a new id;
 * render the alert with key={errorId} so a repeated message mounts a fresh
 * role="alert" node and screen readers announce it again.
 */
export function useAuthError() {
  const [error, setError] = useState<{ message: string; id: number } | null>(
    null,
  );
  const nextId = useRef(0);

  const showError = useCallback((message: string) => {
    nextId.current += 1;
    setError({ message, id: nextId.current });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    errorMsg: error?.message ?? '',
    errorId: error?.id ?? 0,
    showError,
    clearError,
  };
}
