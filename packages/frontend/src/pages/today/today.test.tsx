import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Today from './index';
import * as api from '../../api/preferences';
import axios from '../../utils/axios';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useCurrentUserStore } from '../../store/useCurrentUserStore';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));
jest.mock(
  '../../components/VideoPreviewModal',
  () =>
    ({ url }: { url: string | null }) =>
      url ? <div>preview {url}</div> : null,
);
jest.mock('../../utils/date', () => ({ localToday: () => '2026-12-17' }));
jest.mock('../../api/preferences');
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedAxios = axios as jest.Mocked<typeof axios>;

const options: api.PreferenceOptions = {
  dietTypes: [],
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

const row = (date: string, typeId: number, id: number, name: string) => ({
  date,
  type: { id: typeId },
  meal: {
    id,
    name,
    ingredients: [
      { id: 1, name: 'shrimp' },
      { id: 2, name: 'scallion' },
    ],
  },
});
const TODAY_ROWS = [
  row('2026-12-17', 1, 11, 'Jam toast'),
  row('2026-12-17', 2, 12, 'Braised shrimp'),
  row('2026-12-17', 3, 13, 'Greek salad'),
];
const TOMORROW_ROWS = [
  row('2026-12-18', 1, 21, 'Congee'),
  row('2026-12-18', 2, 22, 'Fried rice'),
  row('2026-12-18', 3, 23, 'Beef stew'),
];

function WeekProbe() {
  const location = useLocation();
  return (
    <div>
      week page {(location.state as { syncCount?: number } | null)?.syncCount}
    </div>
  );
}

const renderToday = (rows: unknown[], state?: unknown) => {
  mockedAxios.get.mockResolvedValue({ data: rows });
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/home/today', state }]}>
      <Routes>
        <Route path='/home/today' element={<Today />} />
        <Route path='/home/wkplans' element={<WeekProbe />} />
      </Routes>
    </MemoryRouter>,
  );
};

beforeEach(() => {
  jest.resetAllMocks();
  useCurrentUserStore.setState({
    currentUser: { id: 1, username: 'u', roles: [] } as any,
  });
  usePreferencesStore.setState({ options, prefs, loaded: true });
});

test('planned: today and its three meals, nothing to save or shuffle', async () => {
  renderToday([...TODAY_ROWS, ...TOMORROW_ROWS]);
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Thursday, Dec 17' }),
  ).toBeInTheDocument();
  expect(screen.getByText('✓ Planned')).toHaveClass('stamp--planned');
  expect(screen.getByRole('link', { name: /see the week/ })).toHaveAttribute(
    'href',
    '/home/wkplans',
  );
  expect(screen.getByRole('button', { name: 'Jam toast' })).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Braised shrimp' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Greek salad' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /save|shuffle/i })).toBeNull();
  expect(mockedAxios.get).toHaveBeenCalledWith('/plans/me', {
    params: { from: '2026-12-17', to: '2026-12-20', sort: 'ASC' },
  });
});

test('nothing planned today → the week page, keeping the onboarding state', async () => {
  renderToday(TOMORROW_ROWS, { syncCount: 2 });
  expect(await screen.findByText('week page 2')).toBeInTheDocument();
});

test('partially planned today stays on Today and marks the gap', async () => {
  renderToday([TODAY_ROWS[0], TODAY_ROWS[2]]);
  expect(
    await screen.findByRole('button', { name: 'Jam toast' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Not planned')).toBeInTheDocument();
  expect(screen.queryByText(/week page/)).toBeNull();
});

test('later unplanned days are called out', async () => {
  renderToday(TODAY_ROWS);
  const link = await screen.findByRole('link', {
    name: 'Fri–Sun not planned · Plan them →',
  });
  expect(link).toHaveAttribute('href', '/home/wkplans');
});

test("tomorrow's meals are previewed", async () => {
  renderToday([...TODAY_ROWS, ...TOMORROW_ROWS]);
  expect(
    await screen.findByText('Tomorrow: Congee · Fried rice · Beef stew'),
  ).toBeInTheDocument();
});

test('ingredients are readable under each meal', async () => {
  renderToday(TODAY_ROWS);
  expect(await screen.findAllByText('shrimp · scallion')).toHaveLength(3);
});

test("Don't suggest again hides the meal and shows the server's swap", async () => {
  mockedApi.hideMeal.mockResolvedValue({
    preferences: prefs,
    sync: {
      replacedPlans: 1,
      removedPlans: 0,
      replacements: [
        {
          planId: 2,
          date: '2026-12-17',
          typeId: 2,
          previousMealId: 12,
          newMeal: {
            date: '2026-12-17',
            typeId: 2,
            mealId: 42,
            mealName: 'Lentil Soup',
          },
        },
      ],
    },
  });
  renderToday(TODAY_ROWS);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Braised shrimp' }),
  );
  expect(
    screen.getByRole('link', { name: 'Swap in week view →' }),
  ).toHaveAttribute('href', '/home/wkplans');
  fireEvent.click(screen.getByRole('button', { name: "Don't suggest again" }));
  expect(
    await screen.findByRole('button', { name: 'Lentil Soup' }),
  ).toBeInTheDocument();
  expect(mockedApi.hideMeal).toHaveBeenCalledWith(12);
});

test('planned today shows the onboarding sync toast here', async () => {
  renderToday(TODAY_ROWS, { syncCount: 3 });
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Updated 3 meals in your saved plans to match your preferences.',
  );
});

test('a meal with a video shows a Video link that opens the preview', async () => {
  const withVideo = {
    ...TODAY_ROWS[1],
    meal: { ...TODAY_ROWS[1].meal, videoUrl: 'https://youtu.be/x' },
  };
  renderToday([TODAY_ROWS[0], withVideo, TODAY_ROWS[2]]);
  fireEvent.click(await screen.findByRole('button', { name: 'Video' }));
  expect(screen.getByText('preview https://youtu.be/x')).toBeInTheDocument();
  // only the meal that has a video gets the link
  expect(screen.getAllByRole('button', { name: 'Video' })).toHaveLength(1);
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
const renderPrepToday = (rows: unknown[], prepWeek: unknown) => {
  mockedAxios.get.mockImplementation(async (url: string) =>
    url.startsWith('/meal-prep/')
      ? { data: prepWeek }
      : { data: rows },
  );
  return render(
    <MemoryRouter initialEntries={['/home/today']}>
      <Routes>
        <Route path='/home/today' element={<Today />} />
        <Route path='/home/wkplans' element={<WeekProbe />} />
      </Routes>
    </MemoryRouter>,
  );
};
const lockedLunch = (date: string) => ({
  ...row(date, 2, 99, 'Chili'),
  locked: true,
  meal: {
    id: 99,
    name: 'Chili',
    ingredients: [],
    videoUrl: 'https://v.test/chili',
  },
});

test('admin prep weekday shows no-breakfast copy and the prep lunch', async () => {
  asAdmin();
  renderPrepToday(
    [lockedLunch('2026-12-17'), row('2026-12-17', 3, 13, 'Greek salad')],
    { enabled: true, meal: { id: 99, name: 'Chili' } },
  );
  expect(await screen.findByText('— No breakfast · meal prep')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Chili' })).toBeInTheDocument();
  expect(screen.getByTitle('Meal prep')).toBeInTheDocument();
  const recipe = screen.getByRole('link', { name: '🔗 Recipe' });
  expect(recipe).toHaveAttribute('href', 'https://v.test/chili');
  expect(recipe).toHaveAttribute('target', '_blank');
  expect(recipe).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.queryByRole('button', { name: 'Video' })).toBeNull();
  expect(prepCalls()[0][0]).toBe('/meal-prep/weeks/2026-12-14');
});

test('prep week with no lunch and no dish asks to pick one', async () => {
  asAdmin();
  renderPrepToday([row('2026-12-17', 3, 13, 'Greek salad')], {
    enabled: true,
    meal: null,
  });
  const pick = await screen.findByRole('link', {
    name: /Pick your prep dish/,
  });
  expect(pick).toHaveAttribute('href', '/home/wkplans');
  expect(screen.getByText('— No breakfast · meal prep')).toBeVisible();
});

test('a weekday with only a locked lunch still counts as not planned', async () => {
  asAdmin();
  renderPrepToday(
    [
      row('2026-12-17', 1, 11, 'Jam toast'),
      row('2026-12-17', 3, 13, 'Greek salad'),
      lockedLunch('2026-12-18'),
    ],
    { enabled: true, meal: { id: 99, name: 'Chili' } },
  );
  expect(
    await screen.findByRole('link', {
      name: 'Fri–Sun not planned · Plan them →',
    }),
  ).toBeInTheDocument();
});

test('a prep week that is off renders Today as usual', async () => {
  asAdmin();
  renderPrepToday(TODAY_ROWS, { enabled: false, meal: null });
  expect(
    await screen.findByRole('button', { name: 'Jam toast' }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/No breakfast/)).toBeNull();
});

test('a failing /meal-prep call leaves Today working', async () => {
  asAdmin();
  mockedAxios.get.mockImplementation(async (url: string) => {
    if (url.startsWith('/meal-prep/')) throw new Error('boom');
    return { data: TODAY_ROWS };
  });
  render(
    <MemoryRouter initialEntries={['/home/today']}>
      <Routes>
        <Route path='/home/today' element={<Today />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole('button', { name: 'Jam toast' }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/No breakfast/)).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('non-admin Today never calls /meal-prep', async () => {
  renderToday(TODAY_ROWS);
  await screen.findByRole('button', { name: 'Jam toast' });
  expect(prepCalls()).toHaveLength(0);
});
