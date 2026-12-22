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

test('the same validation error twice is announced again', () => {
  inRouter(<Signin />);
  const submit = screen.getByRole('button', { name: 'Sign in' });
  fireEvent.click(submit);
  const first = screen.getByRole('alert');
  expect(first).toHaveTextContent('Username and password are required');
  fireEvent.click(submit);
  const second = screen.getByRole('alert');
  expect(second).toHaveTextContent('Username and password are required');
  // a fresh alert node is what makes screen readers speak it again
  expect(second).not.toBe(first);
});

test('the try-again note clears on the next submit', async () => {
  (axios.post as jest.Mock)
    .mockRejectedValueOnce(new Error('nope'))
    .mockReturnValueOnce(new Promise(() => {}));
  inRouter(<Signin />);
  fireEvent.change(screen.getByLabelText('Username'), {
    target: { value: 'a' },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'b' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(
    await screen.findByText('hmm, not quite — try again?'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.queryByText('hmm, not quite — try again?')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('forgot password success is announced', async () => {
  (axios.post as jest.Mock).mockResolvedValueOnce({
    data: { message: 'Check your inbox' },
  });
  inRouter(<ForgotPassword />);
  fireEvent.change(screen.getByLabelText('Username'), {
    target: { value: 'a' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Check your inbox',
  );
});
