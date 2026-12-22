import axios from '../utils/axios';
import { isAxiosError } from 'axios';
import React, { useState } from 'react';
import { Form, Button } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import '../styles/auth.css';
import AuthLayout from '../components/AuthLayout';
import AuthCard from '../components/AuthCard';
import { useAuthError } from '../hooks/useAuthError';

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const { errorMsg, errorId, showError, clearError } = useAuthError();
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setSuccessMsg('');

    if (!username.trim()) {
      showError('Username is required');
      return;
    }

    try {
      setLoading(true);

      const res = await axios.post('/auth/forgot-password', { username });

      // 开发阶段: 如果返回了 resetToken，直接跳转到重置页面
      if (res.data.resetToken) {
        navigate(`/reset-password?token=${res.data.resetToken}`);
        return;
      }

      setSuccessMsg(res.data.message);
    } catch (err) {
      let msg = 'Request failed';
      if (isAxiosError(err)) {
        msg = err.response?.data?.errorMessage || err.message;
      }
      showError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout variant='recover'>
      <AuthCard
        title='Forgot Password'
        subtitle='Enter your username to reset your password'
        hasError={!!errorMsg}
      >
        <Form onSubmit={handleSubmit}>
          {errorMsg && (
            <div key={errorId} className='auth-error' role='alert'>
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className='auth-success' role='status'>
              {successMsg}
            </div>
          )}

          <Form.Group className='mb-4' controlId='forgot-username'>
            <Form.Label>Username</Form.Label>
            <Form.Control
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder='Enter your username'
            />
          </Form.Group>

          <Button type='submit' className='w-100 mb-3' disabled={loading}>
            {loading ? 'Sending...' : 'Reset Password'}
          </Button>

          <div className='auth-switch'>
            Remember your password?{' '}
            <Link to='/signin'>Sign in</Link>
          </div>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
