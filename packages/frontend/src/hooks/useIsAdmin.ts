import { useCurrentUserStore } from '../store/useCurrentUserStore';

export function useIsAdmin(): boolean {
  return useCurrentUserStore(
    (s) => !!s.currentUser?.roles.some((r) => r.roleName === 'admin'),
  );
}
