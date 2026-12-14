import { fireEvent, render } from '@testing-library/react';
import DishPhoto from './DishPhoto';

test('no url shows the first letter', () => {
  const { container } = render(<DishPhoto name="grandma's noodles" />);
  expect(container.querySelector('.dish-letter')).toHaveTextContent('G');
  expect(container.querySelector('img')).toBeNull();
});

test('non-latin names use their first character', () => {
  const { container } = render(<DishPhoto name='咸粥配榨菜' url='' />);
  expect(container.querySelector('.dish-letter')).toHaveTextContent('咸');
});

test('a url renders the photo', () => {
  const { container } = render(
    <DishPhoto name='Braised shrimp' url='x.jpg' className='tile-photo' />,
  );
  const img = container.querySelector('img')!;
  expect(img).toHaveAttribute('src', 'x.jpg');
  expect(img).toHaveClass('tile-photo');
});

test('a broken image falls back to the letter', () => {
  const { container } = render(
    <DishPhoto name='Braised shrimp' url='x.jpg' className='tile-photo' />,
  );
  fireEvent.error(container.querySelector('img')!);
  const letter = container.querySelector('.dish-letter')!;
  expect(letter).toHaveTextContent('B');
  expect(letter).toHaveClass('tile-photo');
  expect(container.querySelector('img')).toBeNull();
});

test('an empty name shows a question mark', () => {
  const { container } = render(<DishPhoto name='  ' />);
  expect(container.querySelector('.dish-letter')).toHaveTextContent('?');
});
