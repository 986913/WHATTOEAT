import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FilterPill from './FilterPill';
import { usePreferencesStore } from '../store/usePreferencesStore';
import type { PreferenceOptions, PreferencesView } from '../api/preferences';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));

const options: PreferenceOptions = {
  dietTypes: [
    { value: 'none', emoji: '🍽️', label: 'No restrictions', caption: '', excludedTags: [] },
    { value: 'vegetarian', emoji: '🥗', label: 'Vegetarian', caption: '', excludedTags: [] },
  ],
  tags: [{ value: 'nuts', emoji: '🥜', label: 'Nuts' }],
  cuisines: [
    { value: 'chinese', emoji: '🥟', label: 'Chinese' },
    { value: 'indian', emoji: '🍛', label: 'Indian' },
  ],
};

const prefs: PreferencesView = {
  dietType: 'vegetarian',
  avoidTags: ['nuts'],
  hiddenMeals: [],
  cuisines: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};

const renderPill = (o: PreferenceOptions | null, p: PreferencesView | null) => {
  usePreferencesStore.setState({ options: o, prefs: p, loaded: true });
  return render(
    <MemoryRouter>
      <FilterPill />
    </MemoryRouter>,
  );
};

test('renders nothing before options are loaded', () => {
  const { container } = renderPill(null, prefs);
  expect(container).toBeEmptyDOMElement();
});

test('shows the diet and avoid summary and links to settings', () => {
  renderPill(options, prefs);
  const link = screen.getByRole('link');
  expect(link).toHaveTextContent('Following Vegetarian · no nuts · Edit');
  expect(link).toHaveAttribute('href', '/home/preferences');
  expect(screen.getByText('Vegetarian').tagName).toBe('B');
});

test('omits the missing part and its separator', () => {
  renderPill(options, { ...prefs, dietType: 'none' });
  expect(screen.getByRole('link')).toHaveTextContent(/^Following no nuts · Edit$/);
});

test('falls back to a prompt when nothing is set', () => {
  renderPill(options, { ...prefs, dietType: 'none', avoidTags: [] });
  const link = screen.getByRole('link', { name: 'Set your food preferences →' });
  expect(link).toHaveAttribute('href', '/home/preferences');
});

test('shows loved and never cuisines', () => {
  renderPill(options, {
    ...prefs,
    dietType: 'none',
    avoidTags: [],
    cuisines: [
      { cuisine: 'chinese', level: 'love' },
      { cuisine: 'indian', level: 'never' },
    ],
  });
  expect(screen.getByRole('link')).toHaveTextContent(
    /^Following ♥ Chinese · no Indian · Edit$/,
  );
});

test('joins every part with a dot, diet first and bold', () => {
  renderPill(options, {
    ...prefs,
    cuisines: [{ cuisine: 'chinese', level: 'love' }],
  });
  expect(screen.getByRole('link')).toHaveTextContent(
    /^Following Vegetarian · no nuts · ♥ Chinese · Edit$/,
  );
  expect(screen.getByText('Vegetarian').tagName).toBe('B');
});
