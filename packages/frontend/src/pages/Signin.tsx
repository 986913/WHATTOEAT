import axios from '../utils/axios';
import { isAxiosError } from 'axios';
import React, { useState } from 'react';
import { Form, Button } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import '../styles/auth.css';
import { API_BASE_URL } from '../config/api';
import AuthLayout from '../components/AuthLayout';
import AuthCard from '../components/AuthCard';
import { useAuthError } from '../hooks/useAuthError';
import { GoogleIcon } from '../components/GoogleIcon';

export default function Signin() {
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const { errorMsg, errorId, showError, clearError } = useAuthError();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    clearError();

    if (!username.trim() || !password.trim()) {
      showError('Username and password are required');
      return;
    }

    try {
      setLoading(true);

      const res = await axios.post('/auth/signin', {
        username,
        password,
      });

      localStorage.setItem('access_token', res.data.access_token);

      navigate('/home/today');
    } catch (err) {
      let msg = 'Sign in failed';

      if (isAxiosError(err)) {
        msg = err.response?.data?.errorMessage || err.message;
      }

      showError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout variant='signin'>
      <AuthCard
        title='Sign in'
        marginNote='welcome back ☺'
        hasError={!!errorMsg}
      >
        <Form onSubmit={handleSubmit}>
          {errorMsg && (
            <div key={errorId} className='auth-error' role='alert'>
              {errorMsg}
            </div>
          )}

          <Form.Group controlId='signin-username'>
            <Form.Label>Username</Form.Label>

            <Form.Control
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Form.Group>

          <Form.Group controlId='signin-password'>
            <Form.Label>Password</Form.Label>

            <Form.Control
              type='password'
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Form.Group>

          <div className='auth-forgot-password mb-3'>
            <Link to='/forgot-password'>Forgot password?</Link>
          </div>

          <Button type='submit' className='w-100 mb-3' disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </Button>

          <div className='auth-divider'>
            <span>or</span>
          </div>

          <Button
            variant='outline-dark'
            className='w-100 mb-3 google-btn'
            onClick={() => {
              window.location.href = `${API_BASE_URL}/api/v1/auth/google`;
            }}
          >
            <GoogleIcon />
            Continue with Google
          </Button>

          <div className='auth-switch'>
            New here? <Link to='/signup'>Start your first week</Link>
          </div>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
