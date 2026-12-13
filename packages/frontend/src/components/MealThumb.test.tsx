import { fireEvent, render, screen } from '@testing-library/react';
import MealThumb from './MealThumb';

test('shows the image linked to its full-size URL', () => {
  render(<MealThumb url='http://img/1.jpg' name='Tofu Salad' />);
  const img = screen.getByRole('img', { name: 'Tofu Salad' });
  expect(img).toHaveAttribute('src', 'http://img/1.jpg');
  expect(screen.getByRole('link')).toHaveAttribute('href', 'http://img/1.jpg');
});

test('marks a URL that fails to load as broken', () => {
  render(<MealThumb url='http://img/404.jpg' name='Tofu Salad' />);
  fireEvent.error(screen.getByRole('img', { name: 'Tofu Salad' }));
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  const link = screen.getByRole('link', { name: /Broken/ });
  expect(link).toHaveAttribute('href', 'http://img/404.jpg');
  expect(link).toHaveAttribute('title', 'Image failed to load: http://img/404.jpg');
});

test('shows a placeholder when there is no URL', () => {
  render(<MealThumb url='' name='Tofu Salad' />);
  expect(screen.getByText('No image')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
