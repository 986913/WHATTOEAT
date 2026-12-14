import { NavLink } from 'react-router-dom';
import { RoleForUI, useMenuStore } from '../store/useMenuStore';
import { useCurrentUserStore } from '../store/useCurrentUserStore';
import Wordmark from './ui/Wordmark';
import UserMenu from './UserMenu';

const PRIMARY = [
  { name: 'Today', to: '/home/today' },
  { name: 'This week', to: '/home/wkplans' },
  { name: 'History', to: '/home/userplans' },
  { name: 'My dishes', to: '/home/mymeals' },
];

export default function SidebarNav({ onLogout }: { onLogout: () => void }) {
  const menus = useMenuStore((s) => s.menus);
  const currUser = useCurrentUserStore((s) => s.currentUser);
  const isAdmin = !!currUser?.roles.some((r) => r.roleName === 'admin');
  const adminMenus = isAdmin
    ? menus.filter((m) => m.id >= 10 && m.roles.includes(RoleForUI.ADMIN))
    : [];

  return (
    <div className='sidebar'>
      <div className='sidebar-brand'>
        <Wordmark size='sm' />
      </div>

      <nav className='sidebar-nav' aria-label='Main'>
        {PRIMARY.map((l) => (
          <NavLink key={l.to} to={l.to} className='sidebar-link'>
            {l.name}
          </NavLink>
        ))}
      </nav>

      {adminMenus.length > 0 && (
        <nav className='sidebar-nav sidebar-nav--admin' aria-label='Admin'>
          <div className='sidebar-section-label'>Admin</div>
          {adminMenus.map((m) => (
            <NavLink key={m.id} to={m.path} className='sidebar-link'>
              {m.name}
            </NavLink>
          ))}
        </nav>
      )}

      <div className='sidebar-user'>
        <UserMenu variant='sidebar' onLogout={onLogout} />
      </div>
    </div>
  );
}
