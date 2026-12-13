import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useCallback, useRef, useState } from 'react';
import axios from '../utils/axios';
import SidebarNav from '../components/SidebarNav';
import HeaderNav from '../components/HeaderNav';
import { useCurrentUserStore } from '../store/useCurrentUserStore';
import { usePreferencesStore } from '../store/usePreferencesStore';
import { needsOnboarding } from '../utils/preferences';

export default function DefaultLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const setCurrentUser = useCurrentUserStore((s) => s.setCurrentUser);
  const clearCurrentUser = useCurrentUserStore((s) => s.clearCurrentUser);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const gateStarted = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('access_token');
    clearCurrentUser();
    // The next user must not see this user's pill, warnings or gate state
    usePreferencesStore.getState().reset();
    navigate('/signin', { replace: true });
  }, [clearCurrentUser, navigate]);

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      navigate('/signin', { replace: true });
      return;
    }

    const runGate = async () => {
      try {
        await usePreferencesStore.getState().load();
        if (!alive.current) return;
        const { options, prefs } = usePreferencesStore.getState();
        if (options && prefs && needsOnboarding(options, prefs)) {
          navigate('/onboarding', { replace: true });
        }
      } catch (e) {
        // Never block or log out because preferences failed to load
        console.warn('Skipping onboarding gate: failed to load preferences', e);
      }
    };

    axios
      .get('/auth/me')
      .then((res) => {
        setCurrentUser(res.data);
        // Preference load + gate runs once per layout mount, not on every
        // re-run of this effect (navigate changes on route change).
        if (gateStarted.current) return;
        gateStarted.current = true;
        runGate();
      })
      .catch(() => {
        handleLogout();
      });
  }, [setCurrentUser, handleLogout, navigate]);

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className='app-layout'>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className='app-sidebar-overlay'
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`app-sidebar${sidebarOpen ? ' app-sidebar-open' : ''}`}>
        <SidebarNav />
      </aside>

      <div className='app-main'>
        <HeaderNav
          onLogout={handleLogout}
          onMenuToggle={() => setSidebarOpen((v) => !v)}
        />

        <main className='app-content'>
          <Outlet />
        </main>

        <footer className='app-footer'>
          <span>🎲 MealDice</span>
          <span className='footer-divider'>·</span>
          <span>Plan smarter. Eat better</span>
          <span className='footer-divider'>·</span>
          <span>© 2026 Mingyue Liu</span>
        </footer>
      </div>
    </div>
  );
}
