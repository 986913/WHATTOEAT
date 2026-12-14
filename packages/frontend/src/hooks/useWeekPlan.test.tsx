import { act, renderHook, waitFor } from '@testing-library/react';
import axios from '../utils/axios';
import { useWeekPlan } from './useWeekPlan';
import { datesInRange, displayRange } from '../utils/week';

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
const mockedAxios = axios as jest.Mocked<typeof axios>;

const THU = '2026-12-17';

/** A saved row as GET /plans/me returns it. */
const row = (date: string, typeId: number, id: number) => ({
  date,
  type: { id: typeId },
  meal: { id, name: `Meal ${id}`, ingredients: [] },
});

const fullWeek = (today: string) =>
  datesInRange(displayRange(today)).flatMap((date, d) =>
    [1, 2, 3].map((typeId) => row(date, typeId, 100 + d * 3 + typeId)),
  );

const draftFor = (dates: string[]) =>
  dates.flatMap((date, d) =>
    [1, 2, 3].map((typeId) => ({
      date,
      typeId,
      mealId: 500 + d * 3 + typeId,
      mealName: `Draft ${d}-${typeId}`,
    })),
  );

const serve = (saved: unknown[], preview: unknown[] = []) => {
  mockedAxios.get.mockResolvedValue({ data: saved });
  mockedAxios.post.mockImplementation(async (url: string, body?: any) => {
    if (url === '/plans/weekly-preview')
      return { data: { draftPlans: preview } };
    if (url === '/plans/replace-meal')
      return { data: { mealId: 999, mealName: 'Swapped' } };
    return { data: {} };
  });
};

const setup = async (today = THU) => {
  const onError = jest.fn();
  const hook = renderHook(() => useWeekPlan(today, { onError }));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return { ...hook, onError };
};

beforeEach(() => jest.clearAllMocks());

test('no saved rows → previews Thu–Sun with days 4, status draft', async () => {
  serve([], draftFor(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']));
  const { result } = await setup();
  expect(mockedAxios.post).toHaveBeenCalledWith('/plans/weekly-preview', {
    startDate: '2026-12-17',
    days: 4,
  });
  expect(result.current.status).toBe('draft');
  // past Mon–Wed are present as read-only slots
  expect(result.current.slots).toHaveLength(21);
});

test('saturday previews 9 days', async () => {
  serve([], []);
  await setup('2026-12-19');
  expect(mockedAxios.post).toHaveBeenCalledWith('/plans/weekly-preview', {
    startDate: '2026-12-19',
    days: 9,
  });
});

test('saved rows → planned, 21 slots Mon–Sun, no preview call', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  expect(result.current.status).toBe('planned');
  expect(result.current.slots).toHaveLength(21);
  expect(mockedAxios.post).not.toHaveBeenCalled();
});

test('weekend with only Sat–Sun saved → drafts the empty Mon–Sun, unsaved', async () => {
  const SAT = '2026-12-19';
  serve(
    [19, 20].flatMap((d, i) =>
      [1, 2, 3].map((t) => row(`2026-12-${d}`, t, 100 + i * 3 + t)),
    ),
    draftFor(datesInRange(displayRange(SAT))),
  );
  const { result } = await setup(SAT);
  const slot = (date: string, typeId: number) =>
    result.current.slots.find((p) => p.date === date && p.typeId === typeId)!;
  // saved weekend kept
  expect(slot('2026-12-19', 1).mealId).toBe(101);
  expect(slot('2026-12-20', 3).mealId).toBe(106);
  // empty next week filled from the preview
  expect(slot('2026-12-21', 1).mealName).toMatch(/^Draft/);
  expect(slot('2026-12-27', 3).mealName).toMatch(/^Draft/);
  expect(result.current.status).toBe('edited');
  expect(result.current.dirtyKeys.size).toBe(21);
});

test('shuffle in planned → edited with one dirty key; discard → planned', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  const friLunch = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 2,
  )!;
  await act(() => result.current.shuffle(friLunch));
  expect(result.current.status).toBe('edited');
  expect(result.current.dirtyKeys).toEqual(new Set(['2026-12-18-2']));
  act(() => result.current.discard());
  expect(result.current.status).toBe('planned');
});

test('save posts all editable slots and no past ones', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  const friLunch = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 2,
  )!;
  await act(() => result.current.shuffle(friLunch));
  let blocked: unknown[] = [];
  await act(async () => {
    blocked = await result.current.save();
  });
  expect(blocked).toEqual([]);
  const commit = mockedAxios.post.mock.calls.find(
    ([url]) => url === '/plans/weekly-commit',
  )!;
  const body = commit[1] as {
    plans: { date: string }[];
    startDate: string;
    endDate: string;
  };
  // the whole editable range is replaced, even days with nothing to send
  expect(body.startDate).toBe('2026-12-17');
  expect(body.endDate).toBe('2026-12-20');
  const plans = body.plans;
  expect(plans).toHaveLength(12);
  expect(Array.from(new Set(plans.map((p) => p.date)))).toEqual([
    '2026-12-17',
    '2026-12-18',
    '2026-12-19',
    '2026-12-20',
  ]);
  expect(result.current.status).toBe('planned');
});

test('save blocked by unresolved AI suggestion', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  const idea = {
    date: '2026-12-19',
    typeId: 3,
    mealId: null,
    isAiSuggestion: true,
    mealName: 'Pho',
  };
  act(() =>
    result.current.setSlots((prev) =>
      prev.map((p) => (p.date === idea.date && p.typeId === 3 ? idea : p)),
    ),
  );
  let blocked: unknown[] = [];
  await act(async () => {
    blocked = await result.current.save();
  });
  expect(blocked).toEqual([idea]);
  expect(
    mockedAxios.post.mock.calls.some(([url]) => url === '/plans/weekly-commit'),
  ).toBe(false);
});

test('setSynced changes slots and the saved snapshot together', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  act(() =>
    result.current.setSynced((prev) =>
      prev.map((p) =>
        p.date === '2026-12-18' && p.typeId === 2
          ? { ...p, mealId: 777, mealName: 'Server swap' }
          : p,
      ),
    ),
  );
  expect(
    result.current.slots.find((p) => p.date === '2026-12-18' && p.typeId === 2)
      ?.mealName,
  ).toBe('Server swap');
  expect(result.current.status).toBe('planned');
});

test('load failure reports an error', async () => {
  mockedAxios.get.mockRejectedValue(new Error('down'));
  const { onError } = await setup();
  expect(onError).toHaveBeenCalledWith('Failed to load your week');
});
