import { act, fireEvent, render, screen } from '@testing-library/react';
import UndoToast from './UndoToast';

afterEach(() => {
  jest.useRealTimers();
});

test('auto-hides after 5 s', () => {
  jest.useFakeTimers();
  const onClose = jest.fn();
  render(
    <UndoToast show message="We won't suggest Tofu Salad again" onUndo={jest.fn()} onClose={onClose} />,
  );
  expect(screen.getByRole('status')).toHaveTextContent("We won't suggest Tofu Salad againUndo");

  act(() => {
    jest.advanceTimersByTime(4999);
  });
  expect(onClose).not.toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(1);
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('a new message restarts the timer', () => {
  jest.useFakeTimers();
  const onClose = jest.fn();
  const { rerender } = render(
    <UndoToast show message='first' onUndo={jest.fn()} onClose={onClose} />,
  );
  act(() => {
    jest.advanceTimersByTime(4000);
  });
  rerender(<UndoToast show message='second' onUndo={jest.fn()} onClose={onClose} />);
  act(() => {
    jest.advanceTimersByTime(4000);
  });
  expect(onClose).not.toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('Undo calls onUndo', () => {
  const onUndo = jest.fn();
  render(<UndoToast show message='m' onUndo={onUndo} onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(onUndo).toHaveBeenCalledTimes(1);
});

test('renders nothing when hidden', () => {
  const { container } = render(
    <UndoToast show={false} message='m' onUndo={jest.fn()} onClose={jest.fn()} />,
  );
  expect(container).toBeEmptyDOMElement();
});
