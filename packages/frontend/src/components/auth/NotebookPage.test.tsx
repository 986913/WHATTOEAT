import { fireEvent, render, screen } from '@testing-library/react';
import NotebookPage from './NotebookPage';

test('decoration is hidden from screen readers', () => {
  const { container } = render(
    <NotebookPage variant='signin' today='2026-12-21' />,
  );
  expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
});

test('signin shows the planned week', () => {
  render(<NotebookPage variant='signin' today='2026-12-21' />);
  for (const t of [
    'this week',
    'dec 21 – 27',
    'pasta again',
    'mapo tofu',
    'groceries',
    'rolled!',
    '✓ PLANNED',
  ])
    expect(screen.getByText(t, { exact: false })).toBeInTheDocument();
  expect(document.querySelectorAll('img[src^="/auth/"]')).toHaveLength(2);
});

test('signup shows an empty week', () => {
  render(<NotebookPage variant='signup' today='2026-12-21' />);
  expect(screen.getByText(/your week starts here/)).toBeInTheDocument();
  expect(screen.queryByText('mapo tofu')).toBeNull();
  expect(screen.queryByText('✓ PLANNED')).toBeNull();
});

test('recover is the quiet page', () => {
  render(<NotebookPage variant='recover' />);
  expect(screen.getByText('happens to the best of us')).toBeInTheDocument();
  expect(document.querySelectorAll('img')).toHaveLength(0);
});

test('a photo that fails to load hides itself, leaving the beige frame', () => {
  render(<NotebookPage variant='signin' today='2026-12-21' />);
  const img = document.querySelector('img[src="/auth/ramen.webp"]')!;
  fireEvent.error(img);
  expect(img).toHaveStyle({ visibility: 'hidden' });
});
