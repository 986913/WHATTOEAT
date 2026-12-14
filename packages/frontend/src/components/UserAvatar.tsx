import { useCurrentUserStore } from '../store/useCurrentUserStore';

/** The current user's photo, or their initial on paper when there is none. */
export default function UserAvatar({ size = 28 }: { size?: number }) {
  const user = useCurrentUserStore((s) => s.currentUser);
  const photo = user?.profile?.photo;
  const style = { width: size, height: size };
  return photo ? (
    <img className='user-avatar' src={photo} alt='' style={style} />
  ) : (
    <span
      className='user-avatar user-avatar--initial'
      style={style}
      aria-hidden='true'
    >
      {(user?.username ?? '?').charAt(0).toUpperCase()}
    </span>
  );
}
