import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * After onboarding: report how many saved plans were swapped, once.
 * Pass `enabled = false` while the page may still hand the state on
 * (Today redirects to the week page when nothing is planned).
 */
export function useSyncCountToast(
  success: (msg: string) => void,
  enabled = true,
): void {
  const location = useLocation();
  const navigate = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (!enabled || done.current) return;
    done.current = true;
    const syncCount = (location.state as { syncCount?: number } | null)
      ?.syncCount;
    if (syncCount && syncCount > 0) {
      success(
        `Updated ${syncCount} meals in your saved plans to match your preferences.`,
      );
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
}
