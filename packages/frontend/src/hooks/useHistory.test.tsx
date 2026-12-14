import { act, renderHook, waitFor } from '@testing-library/react';
import axios from '../utils/axios';
import { useHistory } from './useHistory';

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
const mockedGet = (axios as jest.Mocked<typeof axios>).get;

const T = '2026-12-13'; // Sunday → yesterday is Sat 12

const row = (date: string, typeId: number, name: string) => ({
  date,
  type: { id: typeId },
  meal: { id: typeId, name, ingredients: [] },
});

/** oldest: date of the oldest past plan (null = none); rows: what each window returns */
const serve = (oldest: string | null, rows: unknown[] = []) =>
  mockedGet.mockImplementation(async (_url: string, cfg?: any) => {
    if (cfg?.params?.limit === 1)
      return {
        data: { data: oldest ? [row(oldest, 1, 'Oldest')] : [], total: 0 },
      };
    const { from, to } = cfg.params;
    return {
      data: (rows as { date: string }[]).filter(
        (r) => r.date >= from && r.date <= to,
      ),
    };
  });

const setup = async () => {
  const onError = jest.fn();
  const hook = renderHook(() => useHistory(T, { onError }));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return { ...hook, onError };
};

beforeEach(() => jest.resetAllMocks());

test('loads this week and last week in one request', async () => {
  serve('2026-01-05');
  const { result } = await setup();
  expect(mockedGet).toHaveBeenCalledWith('/plans/me', {
    params: { from: '2026-11-30', to: '2026-12-12', sort: 'DESC' },
  });
  expect(result.current.groups).toHaveLength(2);
});

test('asks for the oldest past plan once', async () => {
  serve('2026-01-05');
  await setup();
  expect(mockedGet).toHaveBeenCalledWith('/plans/me', {
    params: { to: '2026-12-12', sort: 'ASC', page: 1, limit: 1 },
  });
});

test('rows land in their week', async () => {
  serve('2026-01-05', [
    row('2026-12-10', 2, 'Tacos'),
    row('2026-12-01', 3, 'Curry'),
  ]);
  const { result } = await setup();
  expect(result.current.groups[0].slots.map((s) => s.mealName)).toEqual([
    'Tacos',
  ]);
  expect(result.current.groups[1].slots.map((s) => s.mealName)).toEqual([
    'Curry',
  ]);
});

test('loadMore fetches the next two weeks', async () => {
  serve('2026-01-05');
  const { result } = await setup();
  await act(() => result.current.loadMore());
  expect(mockedGet).toHaveBeenCalledWith('/plans/me', {
    params: { from: '2026-11-16', to: '2026-11-29', sort: 'DESC' },
  });
  expect(result.current.groups).toHaveLength(4);
  expect(result.current.hasMore).toBe(true);
});

test('hasMore turns off once the oldest plan is loaded', async () => {
  serve('2026-12-02');
  const { result } = await setup();
  expect(result.current.hasMore).toBe(false);
  expect(result.current.empty).toBe(false);
});

test('no past plans → empty', async () => {
  serve(null);
  const { result } = await setup();
  expect(result.current.empty).toBe(true);
  expect(result.current.hasMore).toBe(false);
});

test('load failure reports an error', async () => {
  mockedGet.mockRejectedValue(new Error('down'));
  const { onError } = await setup();
  expect(onError).toHaveBeenCalledWith('Failed to load your history');
});

test('a double click on loadMore loads the next weeks once', async () => {
  serve('2026-01-05');
  const { result } = await setup();
  const callsBefore = mockedGet.mock.calls.length;
  await act(async () => {
    const a = result.current.loadMore();
    const b = result.current.loadMore();
    await Promise.all([a, b]);
  });
  expect(mockedGet.mock.calls.length - callsBefore).toBe(1);
  const keys = result.current.groups.map((g) => g.week.key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(result.current.groups).toHaveLength(4);
  expect(result.current.loadingMore).toBe(false);
});
