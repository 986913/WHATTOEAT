import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from '../../utils/axios';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';
import { useNavigate } from 'react-router-dom';
import ConfirmModal from '../../components/ConfirmModal';
import PageTitle from '../../components/ui/PageTitle';
import Button from '../../components/ui/Button';
import UserAvatar from '../../components/UserAvatar';
import AppToast from '../../components/AppToast';
import { useToast } from '../../hooks/useToast';
import '../../styles/pages/profile.css';

export default function Profile() {
  const currentUser = useCurrentUserStore((s) => s.currentUser);
  const setCurrentUser = useCurrentUserStore((s) => s.setCurrentUser);
  const navigate = useNavigate();
  const { toast, success } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [photo, setPhoto] = useState('');
  const [gender, setGender] = useState<'1' | '2'>('1');
  const [address, setAddress] = useState('');

  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [showLeaveModal, setShowLeaveModal] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setUsername(currentUser.username || '');
      setPhoto(currentUser.profile?.photo || '');
      setGender((currentUser.profile?.gender as '1' | '2') || '1');
      setAddress(currentUser.profile?.address || '');
    }
  }, [currentUser]);

  const isDirty = useMemo(() => {
    if (!currentUser) return false;
    return (
      username !== (currentUser.username || '') ||
      photo !== (currentUser.profile?.photo || '') ||
      gender !== ((currentUser.profile?.gender as '1' | '2') || '1') ||
      address !== (currentUser.profile?.address || '') ||
      password !== '' ||
      confirmPassword !== ''
    );
  }, [
    currentUser,
    username,
    photo,
    gender,
    address,
    password,
    confirmPassword,
  ]);

  const handleClose = useCallback(() => {
    if (isDirty) {
      setShowLeaveModal(true);
    } else {
      navigate(-1);
    }
  }, [isDirty, navigate]);

  const handleConfirmLeave = () => {
    setShowLeaveModal(false);
    navigate(-1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    // Same rules as Signup
    if (password) {
      if (password.length < 3) {
        setFormError('Password must be at least 3 characters');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match');
        return;
      }
    }

    setLoading(true);
    setFormError('');
    try {
      const payload: Record<string, unknown> = {
        username,
        profile: { gender, address, ...(photo ? { photo } : {}) },
      };
      if (password) {
        payload.password = password;
      }

      await axios.put(`/users/${currentUser.id}`, payload);

      setCurrentUser({
        ...currentUser,
        username,
        profile: {
          ...currentUser.profile,
          gender,
          address,
          photo,
        },
      });

      setPassword('');
      setConfirmPassword('');
      success('Profile saved');
    } catch (err: any) {
      const msg =
        err.response?.data?.message || 'Update failed. Please try again later.';
      setFormError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setLoading(false);
    }
  };

  if (!currentUser) {
    return <p className='prof-loading'>Loading…</p>;
  }

  return (
    <div className='prof-page'>
      <PageTitle
        title='Profile'
        actions={
          <Button variant='quiet' onClick={handleClose}>
            Close
          </Button>
        }
      />

      <div className='prof-avatar'>
        <UserAvatar size={72} />
      </div>

      <form className='prof-form' onSubmit={handleSubmit} noValidate>
        <div className='prof-field'>
          <label htmlFor='prof-username'>Username</label>
          <input
            id='prof-username'
            type='text'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div className='prof-pair'>
          <div className='prof-field'>
            <label htmlFor='prof-password'>New password</label>
            <input
              id='prof-password'
              type='password'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder='Leave blank to keep current'
            />
          </div>
          <div className='prof-field'>
            <label htmlFor='prof-confirm'>Confirm password</label>
            <input
              id='prof-confirm'
              type='password'
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>

        <div className='prof-field'>
          <label htmlFor='prof-photo'>Photo link</label>
          <input
            id='prof-photo'
            type='text'
            value={photo}
            onChange={(e) => setPhoto(e.target.value)}
            placeholder='https://example.com/avatar.jpg'
          />
        </div>

        <fieldset className='prof-field'>
          <legend>Gender</legend>
          <label className='prof-radio'>
            <input
              type='radio'
              name='prof-gender'
              checked={gender === '1'}
              onChange={() => setGender('1')}
            />
            Female
          </label>
          <label className='prof-radio'>
            <input
              type='radio'
              name='prof-gender'
              checked={gender === '2'}
              onChange={() => setGender('2')}
            />
            Male
          </label>
        </fieldset>

        <div className='prof-field'>
          <label htmlFor='prof-address'>Address</label>
          <input
            id='prof-address'
            type='text'
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className='prof-field'>
          <span className='prof-label'>Roles</span>
          <p className='prof-roles'>
            {currentUser.roles.map((r) => r.roleName).join(' · ')}
            <span className='prof-hint'> — only an admin can change these</span>
          </p>
        </div>

        {formError && <p className='form-error'>{formError}</p>}

        <Button
          variant='primary'
          type='submit'
          busy={loading}
          disabled={!username.trim() || !isDirty}
        >
          Save changes
        </Button>
      </form>

      <ConfirmModal
        show={showLeaveModal}
        title='Unsaved changes'
        message='You have unsaved changes. Are you sure you want to leave? Your changes will be lost.'
        onCancel={() => setShowLeaveModal(false)}
        onConfirm={handleConfirmLeave}
      />
      <AppToast {...toast} />
    </div>
  );
}
