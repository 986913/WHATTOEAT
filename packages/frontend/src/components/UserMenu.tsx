import Dropdown from 'react-bootstrap/Dropdown';
import { Link } from 'react-router-dom';
import { useCurrentUserStore } from '../store/useCurrentUserStore';
import { RoleForUI, useMenuStore } from '../store/useMenuStore';
import UserAvatar from './UserAvatar';

interface UserMenuProps {
  onLogout: () => void;
  /** sidebar = drop-up menu under the avatar; sheet = flat list (mobile "Me") */
  variant: 'sidebar' | 'sheet';
  /** called after a link in the sheet is followed */
  onNavigate?: () => void;
}

export default function UserMenu({
  onLogout,
  variant,
  onNavigate,
}: UserMenuProps) {
  const user = useCurrentUserStore((s) => s.currentUser);
  const menus = useMenuStore((s) => s.menus);
  const isAdmin = !!user?.roles.some((r) => r.roleName === 'admin');

  if (variant === 'sheet') {
    const adminMenus = isAdmin
      ? menus.filter((m) => m.id >= 10 && m.roles.includes(RoleForUI.ADMIN))
      : [];
    return (
      <nav className='user-sheet' aria-label='Account'>
        <div className='user-sheet-head'>
          <UserAvatar size={36} />
          <span>{user?.username}</span>
        </div>
        {[
          ['Profile', '/home/profile'],
          ['Preferences', '/home/preferences'],
          ['History', '/home/userplans'],
          ['Feedback', '/home/feedback'],
        ].map(([name, to]) => (
          <Link
            key={to}
            to={to}
            className='user-sheet-link'
            onClick={onNavigate}
          >
            {name}
          </Link>
        ))}
        {adminMenus.length > 0 && (
          <>
            <div className='user-sheet-label'>Admin</div>
            {adminMenus.map((m) => (
              <Link
                key={m.id}
                to={m.path}
                className='user-sheet-link'
                onClick={onNavigate}
              >
                {m.name}
              </Link>
            ))}
          </>
        )}
        <button
          type='button'
          className='user-sheet-link user-sheet-signout'
          onClick={onLogout}
        >
          Sign out
        </button>
      </nav>
    );
  }

  return (
    <Dropdown drop='up' className='user-menu'>
      <Dropdown.Toggle as='button' type='button' className='user-menu-toggle'>
        <UserAvatar />
        <span className='user-menu-name'>{user?.username}</span>
      </Dropdown.Toggle>
      <Dropdown.Menu className='user-menu-list'>
        <Dropdown.Item as={Link} to='/home/profile'>
          Profile
        </Dropdown.Item>
        <Dropdown.Item as={Link} to='/home/preferences'>
          Preferences
        </Dropdown.Item>
        <Dropdown.Item as={Link} to='/home/feedback'>
          Feedback
        </Dropdown.Item>
        <Dropdown.Divider />
        <Dropdown.Item as='button' onClick={onLogout}>
          Sign out
        </Dropdown.Item>
      </Dropdown.Menu>
    </Dropdown>
  );
}
