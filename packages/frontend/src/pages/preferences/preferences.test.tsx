import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Preferences from './index';
import * as api from '../../api/preferences';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
// The real toast animates via react-transition-group, which triggers act() warnings
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='status'>{message}</div> : null,
}));
jest.mock('../../api/preferences');
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedAxios = axios as jest.Mocked<typeof axios>;

const options: api.PreferenceOptions = {
  dietTypes: [
    {
      value: 'none',
      emoji: '🍽️',
      label: 'No restrictions',
      caption: '',
      excludedTags: [],
    },
    {
      value: 'vegan',
      emoji: '🌱',
      label: 'Vegan',
      caption: '',
      excludedTags: [],
    },
  ],
  tags: [
    { value: 'pork', emoji: '🐷', label: 'Pork' },
    { value: 'beef', emoji: '🐄', label: 'Beef' },
    { value: 'nuts', emoji: '🥜', label: 'Nuts' },
  ],
  cuisines: [
    { value: 'chinese', emoji: '🥟', label: 'Chinese' },
    { value: 'thai', emoji: '🍜', label: 'Thai' },
    { value: 'indian', emoji: '🍛', label: 'Indian' },
  ],
};

const basePrefs: api.PreferencesView = {
  dietType: 'none',
  avoidTags: ['nuts'],
  hiddenMeals: [
    { id: 7, name: 'Pork Stir Fry', imageUrl: 'http://img/7.jpg' },
    { id: 8, name: 'Shrimp Tacos', imageUrl: 'http://img/8.jpg' },
  ],
  cuisines: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};

const noSync: api.SyncResult = {
  replacedPlans: 0,
  removedPlans: 0,
  replacements: [],
};

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/home/preferences']}>
      <Preferences />
    </MemoryRouter>,
  );

beforeEach(() => {
  jest.resetAllMocks();
  mockedAxios.get.mockResolvedValue({ data: [] });
  usePreferencesStore.setState({
    options,
    prefs: basePrefs,
    loaded: true,
    load: jest.fn().mockResolvedValue(undefined),
  });
});

test('autosaves a diet change', async () => {
  const d = deferred<api.PreferencesWithSync>();
  mockedApi.savePreferences.mockReturnValue(d.promise);
  renderPage();
  await screen.findByRole('heading', { name: 'Preferences' });
  expect(screen.queryByText('✓ Saved')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('radio', { name: /Vegan/ }));
  await act(async () => {
    d.resolve({
      preferences: { ...basePrefs, dietType: 'vegan' },
      sync: noSync,
    });
  });

  expect(mockedApi.savePreferences).toHaveBeenCalledWith({
    dietType: 'vegan',
    avoidTags: ['nuts'],
    cuisines: [],
  });
  expect(await screen.findByText('✓ Saved')).toBeInTheDocument();
  expect(usePreferencesStore.getState().prefs?.dietType).toBe('vegan');
});

test('rapid clicks send one save at a time, then only the latest state', async () => {
  const d1 = deferred<api.PreferencesWithSync>();
  const d2 = deferred<api.PreferencesWithSync>();
  mockedApi.savePreferences
    .mockReturnValueOnce(d1.promise)
    .mockReturnValueOnce(d2.promise);
  renderPage();
  await screen.findByRole('heading', { name: 'Preferences' });

  await userEvent.click(screen.getByRole('button', { name: /Pork/ }));
  await userEvent.click(screen.getByRole('button', { name: /Beef/ }));
  await userEvent.click(screen.getByRole('button', { name: /Nuts/ }));

  // Optimistic UI already reflects the last click
  expect(screen.getByRole('button', { name: /Pork/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: /Beef/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: /Nuts/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  // ...but only the first save is on the wire
  expect(mockedApi.savePreferences).toHaveBeenCalledTimes(1);
  expect(mockedApi.savePreferences).toHaveBeenLastCalledWith({
    dietType: 'none',
    avoidTags: ['nuts', 'pork'],
    cuisines: [],
  });

  const result = (tags: api.FoodTag[]) => ({
    preferences: { ...basePrefs, avoidTags: tags },
    sync: noSync,
  });
  await act(async () => {
    d1.resolve(result(['pork', 'nuts']));
  });

  // The second save goes out only now, with the latest state
  expect(mockedApi.savePreferences).toHaveBeenCalledTimes(2);
  expect(mockedApi.savePreferences).toHaveBeenLastCalledWith({
    dietType: 'none',
    avoidTags: ['pork', 'beef'],
    cuisines: [],
  });
  expect(screen.queryByText('✓ Saved')).not.toBeInTheDocument();

  await act(async () => {
    d2.resolve(result(['pork', 'beef']));
  });

  expect(await screen.findByText('✓ Saved')).toBeInTheDocument();
  expect(mockedApi.savePreferences).toHaveBeenCalledTimes(2);
  expect(usePreferencesStore.getState().prefs?.avoidTags).toEqual([
    'pork',
    'beef',
  ]);
  expect(screen.getByRole('button', { name: /Nuts/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('on save failure, shows the error and the re-fetched server state', async () => {
  const d = deferred<api.PreferencesWithSync>();
  mockedApi.savePreferences.mockReturnValue(d.promise);
  mockedApi.fetchMine.mockResolvedValue(basePrefs);
  renderPage();
  await screen.findByRole('heading', { name: 'Preferences' });

  await userEvent.click(screen.getByRole('radio', { name: /Vegan/ }));
  expect(screen.getByRole('radio', { name: /Vegan/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await act(async () => {
    d.reject(new Error('boom'));
  });

  expect(
    await screen.findByText(
      "Couldn't save your preferences. Please try again.",
    ),
  ).toBeInTheDocument();
  expect(mockedApi.fetchMine).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('radio', { name: /Vegan/ })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  expect(
    screen.getByRole('radio', { name: /No restrictions/ }),
  ).toHaveAttribute('aria-checked', 'true');
  expect(screen.queryByText('✓ Saved')).not.toBeInTheDocument();
});

test('an error after an earlier success shows the server state, not the pre-burst one', async () => {
  const d1 = deferred<api.PreferencesWithSync>();
  const d2 = deferred<api.PreferencesWithSync>();
  mockedApi.savePreferences
    .mockReturnValueOnce(d1.promise)
    .mockReturnValueOnce(d2.promise);
  const server = { ...basePrefs, dietType: 'vegan' as const };
  mockedApi.fetchMine.mockResolvedValue(server);
  renderPage();
  await screen.findByRole('heading', { name: 'Preferences' });

  await userEvent.click(screen.getByRole('radio', { name: /Vegan/ }));
  await userEvent.click(screen.getByRole('button', { name: /Pork/ }));
  await act(async () => {
    d1.resolve({ preferences: server, sync: noSync });
  });
  await act(async () => {
    d2.reject(new Error('boom'));
  });

  expect(
    await screen.findByText(
      "Couldn't save your preferences. Please try again.",
    ),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Pork/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    ),
  );
  expect(screen.getByRole('radio', { name: /Vegan/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(screen.getByRole('button', { name: /Nuts/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(usePreferencesStore.getState().prefs).toEqual(server);
});

test('shows the sync toast when saved plans were updated', async () => {
  const d = deferred<api.PreferencesWithSync>();
  mockedApi.savePreferences.mockReturnValue(d.promise);
  renderPage();
  await screen.findByRole('heading', { name: 'Preferences' });

  await userEvent.click(screen.getByRole('radio', { name: /Vegan/ }));
  await act(async () => {
    d.resolve({
      preferences: { ...basePrefs, dietType: 'vegan' },
      sync: { replacedPlans: 2, removedPlans: 1, replacements: [] },
    });
  });

  expect(
    await screen.findByText(
      'Updated 3 meals in your saved plans to match your preferences.',
    ),
  ).toBeInTheDocument();
});

test('Show again unhides a meal', async () => {
  mockedApi.unhideMeal.mockResolvedValue({
    preferences: { ...basePrefs, hiddenMeals: [basePrefs.hiddenMeals[1]] },
  });
  renderPage();
  expect(await screen.findByText('Hidden meals (2)')).toBeInTheDocument();

  await userEvent.click(
    screen.getAllByRole('button', { name: 'Show again' })[0],
  );

  await waitFor(() =>
    expect(screen.queryByText('Pork Stir Fry')).not.toBeInTheDocument(),
  );
  expect(mockedApi.unhideMeal).toHaveBeenCalledWith(7);
  expect(screen.getByText('Hidden meals (1)')).toBeInTheDocument();
  expect(screen.getByText('Shrimp Tacos')).toBeInTheDocument();
});

test('uses the page title', async () => {
  const { container } = renderPage();
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Preferences' }),
  ).toBeInTheDocument();
  expect(container.querySelector('.page-header')).toBeNull();
});

describe('cuisines', () => {
  const cuisineRadio = (cuisine: string, level: string) =>
    within(screen.getByRole('radiogroup', { name: cuisine })).getByRole(
      'radio',
      { name: level },
    );

  test('shows the Cuisines section between Avoid and Hidden meals', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Preferences' });
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    ).toEqual(['Diet', 'Avoid', 'Cuisines', 'Hidden meals (2)']);
    expect(
      screen.getByText("More of what you love, none of what you don't."),
    ).toBeInTheDocument();
    // Okay is the default for a cuisine with no entry
    expect(cuisineRadio('Thai', 'Okay')).toHaveAttribute('aria-checked', 'true');
  });

  test('saves Never for a cuisine', async () => {
    const d = deferred<api.PreferencesWithSync>();
    mockedApi.savePreferences.mockReturnValue(d.promise);
    renderPage();
    await screen.findByRole('heading', { name: 'Preferences' });

    await userEvent.click(cuisineRadio('Indian', 'Never'));

    expect(cuisineRadio('Indian', 'Never')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(cuisineRadio('Indian', 'Okay')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(mockedApi.savePreferences).toHaveBeenCalledWith(
      expect.objectContaining({
        cuisines: [{ cuisine: 'indian', level: 'never' }],
      }),
    );
    const saved = {
      ...basePrefs,
      cuisines: [{ cuisine: 'indian' as const, level: 'never' as const }],
    };
    await act(async () => {
      d.resolve({ preferences: saved, sync: noSync });
    });
    expect(await screen.findByText('✓ Saved')).toBeInTheDocument();
    expect(usePreferencesStore.getState().prefs?.cuisines).toEqual(
      saved.cuisines,
    );
  });

  test('choosing Okay removes the cuisine from the saved list', async () => {
    usePreferencesStore.setState({
      prefs: { ...basePrefs, cuisines: [{ cuisine: 'chinese', level: 'love' }] },
    });
    mockedApi.savePreferences.mockReturnValue(new Promise(() => {}));
    renderPage();
    await screen.findByRole('heading', { name: 'Preferences' });
    expect(cuisineRadio('Chinese', 'Love')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await userEvent.click(cuisineRadio('Chinese', 'Okay'));

    expect(mockedApi.savePreferences).toHaveBeenCalledWith({
      dietType: 'none',
      avoidTags: ['nuts'],
      cuisines: [],
    });
    expect(cuisineRadio('Chinese', 'Okay')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('switching Love to Never keeps one entry per cuisine', async () => {
    usePreferencesStore.setState({
      prefs: { ...basePrefs, cuisines: [{ cuisine: 'thai', level: 'love' }] },
    });
    mockedApi.savePreferences.mockReturnValue(new Promise(() => {}));
    renderPage();
    await screen.findByRole('heading', { name: 'Preferences' });

    await userEvent.click(cuisineRadio('Thai', 'Never'));

    expect(mockedApi.savePreferences).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cuisines: [{ cuisine: 'thai', level: 'never' }],
      }),
    );
  });

  test('shows no remaining-meal count', async () => {
    mockedApi.savePreferences.mockReturnValue(new Promise(() => {}));
    renderPage();
    await screen.findByRole('heading', { name: 'Preferences' });

    await userEvent.click(cuisineRadio('Thai', 'Love'));

    expect(mockedApi.savePreferences).toHaveBeenCalledTimes(1);
    expect(mockedApi.previewCount).not.toHaveBeenCalled();
    expect(screen.queryByText(/meals left|meals match/i)).not.toBeInTheDocument();
  });
});
