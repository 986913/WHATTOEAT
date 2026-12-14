import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Signin from './Signin';
import Signup from './Signup';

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

test('sign in is MealDice, not WhatToEat', () => {
  inRouter(<Signin />);
  expect(screen.getByLabelText('MealDice')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  expect(screen.getByText('Plan the week. Cook today.')).toBeInTheDocument();
  expect(screen.queryByText(/WhatToEat|effortlessly/)).toBeNull();
});

test('google sign-in stays', () => {
  inRouter(<Signin />);
  expect(
    screen.getByRole('button', { name: /Continue with Google/ }),
  ).toBeInTheDocument();
});

test('sign up shares the frame', () => {
  const { container } = inRouter(<Signup />);
  expect(screen.getByLabelText('MealDice')).toBeInTheDocument();
  expect(container.querySelector('.card')).toBeNull();
  expect(screen.getByText('Plan the week. Cook today.')).toBeInTheDocument();
});
