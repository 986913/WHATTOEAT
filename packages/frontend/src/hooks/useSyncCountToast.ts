import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** After onboarding: report how many saved plans were swapped, once. */
export function useSyncCountToast(success: (msg: string) => void): void {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const syncCount = (location.state as { syncCount?: number } | null)
      ?.syncCount;
    if (syncCount && syncCount > 0) {
      success(
        `Updated ${syncCount} meals in your saved plans to match your preferences.`,
      );
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
