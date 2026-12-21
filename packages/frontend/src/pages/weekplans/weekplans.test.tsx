import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import WeekPlans from './index';
import * as api from '../../api/preferences';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
// The real toast animates via react-transition-group, which triggers act() warnings
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));
jest.mock('../../components/GroceryListModal', () => () => null);
jest.mock('../../components/VideoPreviewModal', () => () => null);
/** the page's AI callbacks, so a test can stream days into it */
const mockAi: { callbacks?: any } = {};
jest.mock('../../hooks/useAiMealPlan', () => ({
  useAiMealPlan: (callbacks: any) => {
    mockAi.callbacks = callbacks;
    return {
      startGeneration: jest.fn(),
      isConnecting: false,
      cancel: jest.fn(),
    };
  },
}));
jest.mock('../../utils/date', () => ({ localToday: () => '2026-12-17' }));
jest.mock('../../api/preferences');
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedAxios = axios as jest.Mocked<typeof axios>;

const WEEK = [
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
];
const EDITABLE = WEEK.slice(3);

const options: api.PreferenceOptions = {
  dietTypes: [
    {
      value: 'none',
      emoji: '',
      label: 'No restrictions',
      caption: '',
      excludedTags: [],
    },
  ],
  tags: [],
  cuisines: [],
};
const prefs: api.PreferencesView = {
  dietType: 'none',
  avoidTags: [],
  hiddenMeals: [],
  cuisines: [],
  onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
};

const name = (date: string, typeId: number) =>
  `Meal ${date.slice(8)}-${typeId}`;
const savedWeek = WEEK.flatMap((date, d) =>
  [1, 2, 3].map((typeId) => ({
    date,
    type: { id: typeId },
    meal: {
      id: 100 + d * 3 + typeId,
      name: name(date, typeId),
      ingredients: [],
    },
  })),
);
const draftWeek: api.DraftPlan[] = EDITABLE.flatMap((date, d) =>
  [1, 2, 3].map((typeId) => ({
    date,
    typeId,
    mealId: 500 + d * 3 + typeId,
    mealName: `Draft ${date.slice(8)}-${typeId}`,
  })),
);

const serve = ({ saved = [] as unknown[], preview = draftWeek } = {}) => {
  mockedAxios.get.mockResolvedValue({ data: saved });
  mockedAxios.post.mockImplementation(async (url: string, body?: unknown) => {
    if (url === '/plans/weekly-preview')
      return { data: { draftPlans: preview } };
    if (url === '/plans/replace-meal')
      return { data: { mealId: 999, mealName: 'Swapped' } };
    if (url === '/meals/me/save-ai') {
      const { name } = body as { name: string };
      return { data: { id: 900 + name.length, name, imageUrl: '' } };
    }
    return { data: {} };
  });
};

const renderPage = (state?: unknown, search = '') =>
  render(
    <MemoryRouter
      initialEntries={[{ pathname: '/home/wkplans', search, state }]}
    >
      <WeekPlans />
    </MemoryRouter>,
  );

const openTile = (mealName: string) =>
  fireEvent.click(screen.getByRole('button', { name: mealName }));

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'u', roles: [] } as any,
  });
  usePreferencesStore.setState({ options, prefs, loaded: true });
});

test('draft: italic title, scratch paper and Save week', async () => {
  serve();
  const { container } = renderPage();
  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: 'Draft · Thu 17 – Sun 20',
    }),
  ).toBeInTheDocument();
  expect(screen.getByText('Draft · not saved')).toHaveClass('stamp--draft');
  expect(screen.getByRole('button', { name: 'Save week' })).toBeEnabled();
  expect(container.querySelector('.wg')).toHaveClass('is-scratch');
});

test('page reserves room for the floating Save only while it is shown', async () => {
  serve();
  const { container, unmount } = renderPage();
  await screen.findByRole('button', { name: 'Save week' });
  expect(container.querySelector('.wk-page')).toHaveClass('wk-page--primary');
  unmount();
  serve({ saved: savedWeek });
  const planned = renderPage();
  await screen.findByText('✓ Planned');
  expect(planned.container.querySelector('.wk-page')).not.toHaveClass(
    'wk-page--primary',
  );
});

test('planned: no accent action at all', async () => {
  serve({ saved: savedWeek });
  renderPage();
  expect(
    await screen.findByRole('heading', {
      level: 1,
      name: 'This week · Mon 14 – Sun 20',
    }),
  ).toBeInTheDocument();
  expect(screen.getByText('✓ Planned')).toHaveClass('stamp--planned');
  expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
});

test('edited: shuffling one meal offers Save 1 change, Discard goes back', async () => {
  serve({ saved: savedWeek });
  renderPage();
  await screen.findByText('✓ Planned');
  openTile(name('2026-12-18', 2));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Shuffle' }),
  );
  expect(
    await screen.findByRole('button', { name: 'Save 1 change' }),
  ).toBeInTheDocument();
  // the stamp stays: the saved plan still stands, with one change on top
  expect(screen.getByText('✓ Planned')).toHaveClass('stamp--planned');
  expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  expect(await screen.findByText('✓ Planned')).toBeInTheDocument();
});

test("edited: Don't suggest again is disabled until changes are saved or discarded", async () => {
  serve({ saved: savedWeek });
  renderPage();
  await screen.findByText('✓ Planned');
  openTile(name('2026-12-18', 2));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Shuffle' }),
  );
  await screen.findByRole('button', { name: 'Save 1 change' });
  expect(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: "Don't suggest again",
    }),
  ).toBeDisabled();
  expect(
    screen.getByText('Save or discard your changes first'),
  ).toBeInTheDocument();
});

test("planned: Don't suggest again applies the server swap and stays planned", async () => {
  serve({ saved: savedWeek });
  mockedApi.hideMeal.mockResolvedValue({
    preferences: {
      ...prefs,
      hiddenMeals: [{ id: 0, name: 'x', imageUrl: '' }],
    },
    sync: {
      replacedPlans: 1,
      removedPlans: 0,
      replacements: [
        {
          planId: 1,
          date: '2026-12-18',
          typeId: 2,
          previousMealId: 0,
          newMeal: {
            date: '2026-12-18',
            typeId: 2,
            mealId: 42,
            mealName: 'Lentil Soup',
          },
        },
      ],
    },
  });
  renderPage();
  await screen.findByText('✓ Planned');
  openTile(name('2026-12-18', 2));
  fireEvent.click(screen.getByRole('button', { name: "Don't suggest again" }));
  expect(
    await screen.findByRole('button', { name: 'Lentil Soup' }),
  ).toBeInTheDocument();
  expect(screen.getByText('✓ Planned')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent("We won't suggest");
});

test('saving a draft skips no-match slots and turns planned', async () => {
  serve({
    preview: [
      { date: '2026-12-17', typeId: 1, mealId: null, noMatch: true },
      { date: '2026-12-17', typeId: 2, mealId: 12, mealName: 'Tofu Salad' },
      { date: '2026-12-17', typeId: 3, mealId: 13, mealName: 'Paneer Curry' },
    ],
  });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Save week' }));
  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/plans/weekly-commit', {
      startDate: '2026-12-17',
      endDate: '2026-12-20',
      plans: [
        { date: '2026-12-17', typeId: 2, mealId: 12 },
        { date: '2026-12-17', typeId: 3, mealId: 13 },
      ],
    }),
  );
  expect(await screen.findByText('✓ Planned')).toBeInTheDocument();
});

/** Plan around… a week whose meals are new ideas wherever `idea` names one */
const planIdeas = async (
  idea: (date: string, typeId: number) => string | null,
  cuisine?: string,
) => {
  renderPage(undefined, '?ai=true');
  fireEvent.change(
    await screen.findByLabelText('What should this week be planned around?'),
    { target: { value: 'more fish' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Plan my week' }));
  await waitFor(() =>
    expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(12),
  );
  act(() => {
    for (const date of EDITABLE)
      mockAi.callbacks.onDay({
        date,
        meals: [1, 2, 3].map((typeId) => {
          const newName = idea(date, typeId);
          return newName
            ? {
                typeId,
                mealId: null,
                suggestion: { name: newName, ingredients: ['fish'], cuisine },
              }
            : { typeId, mealId: 700 + typeId, mealName: name(date, typeId) };
        }),
      });
    mockAi.callbacks.onDone();
  });
};

test('saving a week with new ideas adds them and says so', async () => {
  serve();
  await planIdeas((date, typeId) =>
    date === '2026-12-17' && typeId > 1 ? `Idea ${typeId}` : null,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save week' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Added 2 new ideas to your dishes',
  );
  expect(await screen.findByText('✓ Planned')).toBeInTheDocument();
});

test('Save is enabled when the week holds only new ideas', async () => {
  serve();
  await planIdeas((date, typeId) => `Idea ${date}-${typeId}`);
  expect(screen.getByRole('button', { name: 'Save week' })).toBeEnabled();
});

test('no success toast when the week itself fails to save', async () => {
  serve();
  const served = mockedAxios.post.getMockImplementation()!;
  mockedAxios.post.mockImplementation(async (url: string, body?: unknown) => {
    if (url === '/plans/weekly-commit') throw new Error('down');
    return served(url, body);
  });
  await planIdeas((date, typeId) =>
    date === '2026-12-17' && typeId === 2 ? 'Idea 2' : null,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save week' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Failed to save your week',
  );
  expect(screen.queryByText(/Added .* to your dishes/)).not.toBeInTheDocument();
});

test('Plan around… ending early leaves no stuck skeletons and says which days', async () => {
  serve({ saved: savedWeek });
  renderPage(undefined, '?ai=true');
  fireEvent.change(
    await screen.findByLabelText('What should this week be planned around?'),
    { target: { value: 'more fish' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Plan my week' }));
  await waitFor(() =>
    expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(12),
  );
  act(() => {
    for (const date of ['2026-12-17', '2026-12-18'])
      mockAi.callbacks.onDay({
        date,
        meals: [1, 2, 3].map((typeId) => ({
          typeId,
          mealId: 700 + typeId,
          mealName: `Fish ${date.slice(8)}-${typeId}`,
        })),
      });
    mockAi.callbacks.onDone();
  });
  expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(0);
  expect(screen.getAllByText('Not planned')).toHaveLength(6);
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't plan Sat–Sun");
});

const prepWeek = EDITABLE.flatMap((date, d) => [
  { date, typeId: 1, mealId: null, prep: 'skipped' },
  d === 0
    ? { date, typeId: 2, mealId: null, prep: 'pending' }
    : {
        date,
        typeId: 2,
        mealId: 300 + d,
        mealName: `Prep ${d}`,
        prep: 'locked',
      },
  { date, typeId: 3, mealId: 500 + d, mealName: `Dinner ${d}` },
]);

test('Plan around keeps locked lunches and skipped breakfasts', async () => {
  serve({ preview: prepWeek as any });
  renderPage(undefined, '?ai=true');
  fireEvent.change(
    await screen.findByLabelText('What should this week be planned around?'),
    { target: { value: 'more fish' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'Plan my week' }));
  await waitFor(() =>
    expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(4),
  );
  act(() => {
    for (const date of EDITABLE)
      mockAi.callbacks.onDay({
        date,
        meals: [1, 2, 3].map((typeId) => ({
          typeId,
          mealId: 700 + typeId,
          mealName: `Fish ${date.slice(8)}-${typeId}`,
        })),
      });
    mockAi.callbacks.onDone();
  });
  expect(screen.getByRole('button', { name: 'Prep 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Fish 17-3' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Fish 17-1' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fish 17-2' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fish 18-2' })).toBeNull();
});

test('skipped and pending slots have no shuffle control', async () => {
  serve({ preview: prepWeek as any });
  renderPage();
  await screen.findByRole('button', { name: 'Save week' });
  // 4 dinners + 3 locked lunches can shuffle; 4 skipped + 1 pending cannot
  expect(screen.getAllByRole('button', { name: /^Shuffle / })).toHaveLength(7);
});

test('Save week is disabled when nothing can be saved', async () => {
  serve({
    preview: [1, 2, 3].map((typeId) => ({
      date: '2026-12-17',
      typeId,
      mealId: null,
      noMatch: true,
    })),
  });
  renderPage();
  expect(
    await screen.findByRole('button', { name: 'Save week' }),
  ).toBeDisabled();
});

test('shows the onboarding sync toast', async () => {
  serve();
  renderPage({ syncCount: 2 });
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Updated 2 meals in your saved plans to match your preferences.',
  );
});

test('no AI-template copy is left', async () => {
  serve();
  const { container } = renderPage();
  await screen.findByRole('button', { name: 'Save week' });
  expect(container).not.toHaveTextContent(/AI Generate|Draft Preview|✨/);
  expect(
    screen.getByRole('button', { name: 'Plan around…' }),
  ).toBeInTheDocument();
});

const saveAiBodies = () =>
  mockedAxios.post.mock.calls
    .filter(([url]) => url === '/meals/me/save-ai')
    .map(([, body]) => body);

test("saving a week keeps each new idea's cuisine", async () => {
  serve();
  await planIdeas(
    (date, typeId) =>
      date === '2026-12-17' && typeId === 2 ? 'Tom yum' : null,
    'thai',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save week' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Added 1 new idea to your dishes',
  );
  expect(saveAiBodies()).toEqual([
    expect.objectContaining({ name: 'Tom yum', cuisine: 'thai' }),
  ]);
});

test('Add to my dishes keeps the cuisine of a regenerated idea', async () => {
  serve();
  const served = mockedAxios.post.getMockImplementation()!;
  mockedAxios.post.mockImplementation(async (url: string, body?: unknown) => {
    if (url === '/ai/regenerate-meal')
      return {
        data: {
          mealId: null,
          mealName: 'Bibimbap',
          isAiSuggestion: true,
          reason: 'More rice bowls',
          suggestion: {
            name: 'Bibimbap',
            ingredients: ['rice'],
            cuisine: 'korean',
          },
        },
      };
    return served(url, body);
  });
  await planIdeas(
    (date, typeId) =>
      date === '2026-12-17' && typeId === 2 ? 'Tom yum' : null,
    'thai',
  );
  openTile('Tom yum New idea');
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Shuffle' }),
  );
  expect(
    await within(screen.getByRole('dialog')).findByRole('heading', {
      name: 'Bibimbap',
    }),
  ).toBeInTheDocument();
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Add to my dishes',
    }),
  );
  await waitFor(() =>
    expect(saveAiBodies()).toEqual([
      expect.objectContaining({ name: 'Bibimbap', cuisine: 'korean' }),
    ]),
  );
});

const asAdmin = () =>
  useCurrentUserStore.setState({
    currentUser: {
      id: 1,
      username: 'u',
      roles: [{ roleName: 'admin' }],
    } as any,
  });
const prepCalls = () =>
  mockedAxios.get.mock.calls.filter(([url]) =>
    String(url).includes('/meal-prep'),
  );

test('admins see the meal prep panel', async () => {
  asAdmin();
  serve({ saved: savedWeek });
  mockedAxios.get.mockImplementation(async (url: string) =>
    url.startsWith('/meal-prep/')
      ? { data: { enabled: true, meal: null } }
      : { data: savedWeek },
  );
  renderPage();
  expect(
    await screen.findByRole('checkbox', { name: '🍱 Meal prep' }),
  ).toBeInTheDocument();
  expect(prepCalls()[0][0]).toBe('/meal-prep/weeks/2026-12-14');
});

test('non-admins never see it and never call /meal-prep', async () => {
  serve({ saved: savedWeek });
  renderPage();
  await screen.findByText('✓ Planned');
  expect(screen.queryByText('🍱 Meal prep')).toBeNull();
  expect(prepCalls()).toHaveLength(0);
});

test('confirming a prep dish keeps the unsaved draft around it', async () => {
  asAdmin();
  const curry = {
    id: 77,
    name: 'Curry',
    imageUrl: '',
    videoUrl: 'https://v.test/77',
    cuisine: null,
  };
  const onWeek = (lunch: (date: string) => object) => [
    ...['2026-12-17', '2026-12-18'].flatMap((date) => [
      { date, typeId: 1, mealId: null, prep: 'skipped' },
      lunch(date),
      { date, typeId: 3, mealId: 600, mealName: `Dinner ${date.slice(8)}` },
    ]),
    ...draftWeek.filter((p) => p.date >= '2026-12-19'),
  ];
  let saved: unknown[] = [];
  let preview = onWeek((date) => ({ date, typeId: 2, mealId: null, prep: 'pending' }));
  mockedAxios.get.mockImplementation(async (url: string) =>
    url.startsWith('/meal-prep/')
      ? { data: { enabled: true, meal: null } }
      : { data: saved },
  );
  mockedAxios.post.mockImplementation(async (url: string) => {
    if (url === '/plans/weekly-preview') return { data: { draftPlans: preview } };
    if (url === '/plans/replace-meal')
      return { data: { mealId: 999, mealName: 'Swapped' } };
    if (url === '/meal-prep/roll') return { data: { meal: curry } };
    return { data: {} };
  });
  mockedAxios.put.mockImplementation(async () => {
    // the server locks Thu/Fri lunches; a fresh preview would re-roll dinners
    saved = ['2026-12-17', '2026-12-18'].map((date) => ({
      date,
      type: { id: 2 },
      meal: { id: 77, name: 'Curry', ingredients: [] },
      locked: true,
    }));
    preview = onWeek((date) => ({
      date,
      typeId: 2,
      mealId: 77,
      mealName: 'Curry',
      prep: 'locked',
    })).map((p) =>
      (p as { typeId: number }).typeId === 3 ? { ...p, mealName: 'Rerolled' } : p,
    );
    return { data: { enabled: true, meal: curry } };
  });

  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Shuffle Dinner 17' }));
  expect(await screen.findByRole('button', { name: 'Swapped' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '🎲 Roll' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Prep this' }));

  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: 'Curry' })).toHaveLength(2),
  );
  expect(screen.getByRole('button', { name: 'Swapped' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Dinner 18' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rerolled' })).toBeNull();
});
