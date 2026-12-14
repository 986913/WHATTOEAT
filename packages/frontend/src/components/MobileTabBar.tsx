import { useState } from 'react';
import Offcanvas from 'react-bootstrap/Offcanvas';
import { NavLink } from 'react-router-dom';
import UserMenu from './UserMenu';

const TABS = [
  { name: 'Today', to: '/home/today', icon: 'fa-house' },
  { name: 'Week', to: '/home/wkplans', icon: 'fa-calendar-week' },
  { name: 'Dishes', to: '/home/mymeals', icon: 'fa-bowl-food' },
];

export default function MobileTabBar({ onLogout }: { onLogout: () => void }) {
  const [meOpen, setMeOpen] = useState(false);

  return (
    <>
      <nav className='tabbar' aria-label='Main'>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} className='tabbar-tab'>
            <span className='tabbar-pip' aria-hidden='true' />
            <i className={`fa-solid ${t.icon}`} aria-hidden='true' />
            <span>{t.name}</span>
          </NavLink>
        ))}
        <button
          type='button'
          className={`tabbar-tab${meOpen ? ' active' : ''}`}
          onClick={() => setMeOpen(true)}
        >
          <span className='tabbar-pip' aria-hidden='true' />
          <i className='fa-solid fa-user' aria-hidden='true' />
          <span>Me</span>
        </button>
      </nav>

      <Offcanvas
        show={meOpen}
        onHide={() => setMeOpen(false)}
        placement='bottom'
        className='me-sheet'
      >
        <Offcanvas.Body>
          <UserMenu
            variant='sheet'
            onLogout={onLogout}
            onNavigate={() => setMeOpen(false)}
          />
        </Offcanvas.Body>
      </Offcanvas>
    </>
  );
}
