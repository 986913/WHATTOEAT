import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Signin from './Signin';
import Signup from './Signup';
import ForgotPassword from './ForgotPassword';
import axios from '../utils/axios';

jest.mock('axios', () => ({
  __esModule: true,
  default: { create: jest.fn() },
  isAxiosError: () => false,
}));

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

const inRouter = (ui: React.ReactElement) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

test('sign in is the notebook spread', () => {
  const { container } = inRouter(<Signin />);
  expect(screen.getByLabelText('MealDice')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  expect(screen.getByText('welcome back ☺')).toBeInTheDocument();
  expect(screen.queryByText('Plan the week. Cook today.')).toBeNull();
  expect(screen.queryByText(/WhatToEat|effortlessly/)).toBeNull();
  expect(container.querySelector('.nb-page--signin')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
});

test('google sign-in stays', () => {
  inRouter(<Signin />);
  expect(
    screen.getByRole('button', { name: /Continue with Google/ }),
  ).toBeInTheDocument();
});

test('labels name their inputs', () => {
  inRouter(<Signin />);
  expect(screen.getByLabelText('Username')).toHaveAttribute(
    'id',
    'signin-username',
  );
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
});

test('switch links are real links', () => {
  inRouter(<Signin />);
  expect(
    screen.getByRole('link', { name: 'Start your first week' }),
  ).toHaveAttribute('href', '/signup');
  expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
    'href',
    '/forgot-password',
  );
});

test('failed sign-in shows an announced error and marks the card', async () => {
  (axios.post as jest.Mock).mockRejectedValueOnce(new Error('nope'));
  const { container } = inRouter(<Signin />);
  fireEvent.change(screen.getByLabelText('Username'), {
    target: { value: 'a' },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'b' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sign in failed');
  expect(container.querySelector('.auth-card')).toHaveClass('auth-card--error');
  expect(screen.getByText('hmm, not quite — try again?')).toBeInTheDocument();
});

test('sign up keeps Google, the tagline and an empty week', () => {
  const { container } = inRouter(<Signup />);
  expect(
    screen.getByRole('button', { name: /Continue with Google/ }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Start my first week' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Plan the week. Cook today.')).toBeInTheDocument();
  expect(container.querySelector('.nb-page--signup')).not.toBeNull();
  expect(container.querySelector('.card')).toBeNull();
  for (const l of ['Username', 'Email', 'Password', 'Confirm Password'])
    expect(screen.getByLabelText(l)).toBeInTheDocument();
});

test('forgot password uses the quiet page', () => {
  const { container } = inRouter(<ForgotPassword />);
  expect(container.querySelector('.nb-page--recover')).not.toBeNull();
});
