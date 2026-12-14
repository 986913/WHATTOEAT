import { fireEvent, render, screen } from '@testing-library/react';
import Wordmark from './Wordmark';
import Button from './Button';
import PageTitle from './PageTitle';
import PlanStamp from './PlanStamp';

test('Wordmark is labelled MealDice with a decorative pip', () => {
  render(<Wordmark />);
  const mark = screen.getByLabelText('MealDice');
  const pip = mark.querySelector('.wm-pip');
  expect(pip).not.toBeNull();
  expect(pip).toHaveAttribute('aria-hidden', 'true');
});

test('primary Button uses the accent class and fires onClick', () => {
  const onClick = jest.fn();
  render(
    <Button variant='primary' onClick={onClick}>
      Save week
    </Button>,
  );
  const btn = screen.getByRole('button', { name: 'Save week' });
  expect(btn).toHaveClass('btn-primary-ink');
  fireEvent.click(btn);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('disabled Button does not fire', () => {
  const onClick = jest.fn();
  render(
    <Button variant='quiet' onClick={onClick} disabled>
      Discard
    </Button>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(onClick).not.toHaveBeenCalled();
});

test('busy Button sets aria-busy', () => {
  render(
    <Button variant='primary' busy>
      Save
    </Button>,
  );
  expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
});

test('PageTitle renders an italic h1 with status and actions', () => {
  render(
    <PageTitle
      title='Draft · Mon 14 – Sun 20'
      italic
      status={<span>Rolled just now</span>}
      actions={<button>Save week</button>}
    />,
  );
  const h1 = screen.getByRole('heading', {
    level: 1,
    name: 'Draft · Mon 14 – Sun 20',
  });
  expect(h1).toHaveClass('is-italic');
  expect(screen.getByText('Rolled just now')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save week' })).toBeInTheDocument();
});

test('PageTitle uses its own ui-page-title classes, not the legacy admin .page-title', () => {
  const { container } = render(
    <PageTitle
      title='This week'
      status={<span>Planned</span>}
      actions={<button>Grocery list</button>}
    />,
  );
  const header = container.querySelector('header')!;
  expect(header).toHaveClass('ui-page-title');
  expect(header).not.toHaveClass('page-title');
  expect(screen.getByText('Planned').parentElement).toHaveClass(
    'ui-page-title-status',
  );
  expect(
    screen.getByRole('button', { name: 'Grocery list' }).parentElement,
  ).toHaveClass('ui-page-title-actions');
});

test('PlanStamp: planned is a solid stamp, draft a dashed one', () => {
  const { rerender } = render(<PlanStamp state='planned' />);
  expect(screen.getByText('✓ Planned')).toHaveClass('stamp', 'stamp--planned');
  rerender(<PlanStamp state='draft' />);
  expect(screen.getByText('Draft · not saved')).toHaveClass(
    'stamp',
    'stamp--draft',
  );
});
