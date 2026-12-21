import { act, renderHook, waitFor } from '@testing-library/react';
import axios from '../utils/axios';
import { useWeekPlan, type SaveResult, type WeekPlan } from './useWeekPlan';
import type { MealCardPlan } from '../types/plan';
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

/** POST /meals/me/save-ai: ids 901, 902, … per call unless a test overrides it */
const saveAi: jest.Mock = jest.fn(async (body: any) => ({
  data: { id: 900 + saveAi.mock.calls.length, name: body.name, imageUrl: '' },
}));

const serve = (saved: unknown[], preview: unknown[] = []) => {
  mockedAxios.get.mockResolvedValue({ data: saved });
  mockedAxios.post.mockImplementation(async (url: string, body?: any) => {
    if (url === '/plans/weekly-preview')
      return { data: { draftPlans: preview } };
    if (url === '/meals/me/save-ai') return saveAi(body);
    if (url === '/plans/replace-meal')
      return { data: { mealId: 999, mealName: 'Swapped' } };
    return { data: {} };
  });
};

const setup = async (today = THU, isAdmin = false) => {
  const onError = jest.fn();
  const hook = renderHook(() => useWeekPlan(today, { onError, isAdmin }));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return { ...hook, onError };
};
const setupAdmin = () => setup(THU, true);

beforeEach(() => {
  jest.clearAllMocks();
  saveAi.mockImplementation(async (body: any) => ({
    data: { id: 900 + saveAi.mock.calls.length, name: body.name, imageUrl: '' },
  }));
});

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

/** a full editable week as an admin's preview returns it: prep lunches + skipped breakfasts */
const prepPreview = (dates: string[]) =>
  dates.flatMap((date, d) => [
    { date, typeId: 1, mealId: null, prep: 'skipped' },
    {
      date,
      typeId: 2,
      mealId: 300 + d,
      mealName: `Prep ${d}`,
      prep: 'locked',
    },
    { date, typeId: 3, mealId: 500 + d, mealName: `Dinner ${d}` },
  ]);

test('reload drafts breakfast and dinner around saved locked lunches', async () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  serve(
    dates.map((date, d) => ({ ...row(date, 2, 300 + d), locked: true })),
    prepPreview(dates),
  );
  const { result } = await setupAdmin();
  const slot = (date: string, typeId: number) =>
    result.current.slots.find((p) => p.date === date && p.typeId === typeId)!;
  expect(result.current.status).toBe('draft');
  expect(slot('2026-12-18', 3).mealName).toBe('Dinner 1');
  expect(slot('2026-12-18', 1).prep).toBe('skipped');
  expect(slot('2026-12-18', 2).prep).toBe('locked');
  expect(slot('2026-12-18', 2).mealId).toBe(301);
});

test('saved admin week fills skipped breakfasts and stays planned', async () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const saved = dates.flatMap((date, d) => [
    { ...row(date, 2, 300 + d), locked: true },
    row(date, 3, 400 + d),
  ]);
  serve(saved, prepPreview(dates));
  const { result } = await setupAdmin();
  const slot = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 1,
  )!;
  expect(slot.prep).toBe('skipped');
  expect(result.current.status).toBe('planned');
  expect(result.current.dirtyKeys.size).toBe(0);
});

test('non-admin: a saved week with a missing slot stays empty and planned, no preview', async () => {
  const saved = fullWeek(THU).filter(
    (r) => !(r.date === '2026-12-18' && r.type.id === 1),
  );
  serve(
    saved,
    draftFor(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']),
  );
  const { result } = await setup();
  const slot = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 1,
  )!;
  expect(slot.mealId).toBeNull();
  expect(result.current.status).toBe('planned');
  expect(mockedAxios.post).not.toHaveBeenCalled();
});

/** saved dinners Thu–Sun and a saved weekend; Thu/Fri breakfast + lunch hold nothing */
const dinnersAndWeekend = () =>
  fullWeek(THU).filter(
    (r) =>
      r.date >= THU &&
      (r.type.id === 3 || r.date === '2026-12-19' || r.date === '2026-12-20'),
  );

test('admin: a week just turned off re-drafts Mon–Fri breakfast and lunch, unsaved', async () => {
  serve(
    dinnersAndWeekend(),
    draftFor(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']),
  );
  const { result } = await setupAdmin();
  for (const key of ['2026-12-17-1', '2026-12-17-2', '2026-12-18-1', '2026-12-18-2']) {
    const p = result.current.slots.find(
      (s) => `${s.date}-${s.typeId}` === key,
    )!;
    expect(p.mealName).toMatch(/^Draft/);
    expect(p.prep).toBeUndefined();
  }
  // saved slots keep their saved meal
  expect(slotAt(result, '2026-12-17', 3).mealName).toBe('Meal 112');
  expect(result.current.status).toBe('edited');
  expect(result.current.dirtyKeys).toEqual(
    new Set(['2026-12-17-1', '2026-12-17-2', '2026-12-18-1', '2026-12-18-2']),
  );
});

test('admin: an on week with no dish fills skipped breakfasts and pending lunches, planned', async () => {
  const preview = [
    ...['2026-12-17', '2026-12-18'].flatMap((date, d) => [
      { date, typeId: 1, mealId: null, prep: 'skipped' },
      { date, typeId: 2, mealId: null, prep: 'pending' },
      { date, typeId: 3, mealId: 500 + d, mealName: `Dinner ${d}` },
    ]),
    ...draftFor(['2026-12-19', '2026-12-20']),
  ];
  serve(dinnersAndWeekend(), preview);
  const { result } = await setupAdmin();
  expect(slotAt(result, '2026-12-17', 1).prep).toBe('skipped');
  expect(slotAt(result, '2026-12-18', 2).prep).toBe('pending');
  // saved dinners are not replaced by the preview's
  expect(slotAt(result, '2026-12-17', 3).mealName).toBe('Meal 112');
  expect(result.current.status).toBe('planned');
  expect(result.current.dirtyKeys.size).toBe(0);
});

test('admin role arriving after the first load: the admin load wins', async () => {
  let releaseFirst!: () => void;
  serve(
    dinnersAndWeekend(),
    draftFor(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']),
  );
  mockedAxios.get.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        releaseFirst = () => resolve({ data: dinnersAndWeekend() });
      }),
  );
  const onError = jest.fn();
  const { result, rerender } = renderHook(
    ({ isAdmin }) => useWeekPlan(THU, { onError, isAdmin }),
    { initialProps: { isAdmin: false } },
  );
  rerender({ isAdmin: true });
  await waitFor(() =>
    expect(slotAt(result, '2026-12-17', 1).mealName).toMatch(/^Draft/),
  );
  // the non-admin load resolves last and must not undo the admin fill
  await act(async () => releaseFirst());
  expect(slotAt(result, '2026-12-17', 1).mealName).toMatch(/^Draft/);
  expect(result.current.loading).toBe(false);
});

test('shuffling a locked lunch makes it a normal edited slot', async () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const saved = [
    ...dates.map((date, d) => ({ ...row(date, 2, 300 + d), locked: true })),
    row('2026-12-17', 3, 400),
  ];
  serve(saved, prepPreview(dates));
  const { result } = await setup();
  const lunch = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 2,
  )!;
  expect(lunch.prep).toBe('locked');
  await act(() => result.current.shuffle(lunch));
  const after = result.current.slots.find(
    (p) => p.date === '2026-12-18' && p.typeId === 2,
  )!;
  expect(after.prep).toBeUndefined();
  expect(after.mealId).toBe(999);
  expect(result.current.dirtyKeys.has('2026-12-18-2')).toBe(true);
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
  let res!: SaveResult;
  await act(async () => {
    res = await result.current.save();
  });
  expect(res).toEqual({ blocked: [], added: 0, saved: true });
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

type Idea = { date: string; typeId: number; name: string };
const idea = ({ date, typeId, name }: Idea): MealCardPlan => ({
  date,
  typeId,
  mealId: null,
  isAiSuggestion: true,
  mealName: name,
  suggestionIngredients: ['rice'],
});
/** put AI ideas into the loaded week */
const putIdeas = (result: { current: WeekPlan }, ideas: MealCardPlan[]) =>
  act(() =>
    result.current.setSlots((prev) =>
      prev.map(
        (p) =>
          ideas.find((i) => i.date === p.date && i.typeId === p.typeId) ?? p,
      ),
    ),
  );
const saveAiCalls = () =>
  mockedAxios.post.mock.calls
    .filter(([url]) => url === '/meals/me/save-ai')
    .map(([, body]) => body as { typeId: number; name: string });
const commitPlans = () =>
  (
    mockedAxios.post.mock.calls.find(
      ([url]) => url === '/plans/weekly-commit',
    )?.[1] as { plans: { date: string; typeId: number; mealId: number }[] }
  )?.plans;
const slotAt = (result: { current: WeekPlan }, date: string, typeId: number) =>
  result.current.slots.find((p) => p.date === date && p.typeId === typeId)!;

test('save adds new ideas once per name, then commits them as your dishes', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  putIdeas(result, [
    idea({ date: '2026-12-19', typeId: 3, name: 'Pho' }),
    idea({ date: '2026-12-20', typeId: 3, name: ' pho ' }),
    idea({ date: '2026-12-19', typeId: 2, name: 'Congee' }),
  ]);
  let res!: SaveResult;
  await act(async () => {
    res = await result.current.save();
  });
  expect(
    saveAiCalls()
      .map((b) => b.name)
      .sort(),
  ).toEqual(['Congee', 'Pho']);
  expect(res).toEqual({ blocked: [], added: 2, saved: true });
  const pho = slotAt(result, '2026-12-19', 3).mealId;
  const congee = slotAt(result, '2026-12-19', 2).mealId;
  expect(pho).toBeGreaterThan(900);
  expect(congee).toBeGreaterThan(900);
  expect(pho).not.toBe(congee);
  expect(commitPlans()).toEqual(
    expect.arrayContaining([
      { date: '2026-12-19', typeId: 3, mealId: pho },
      { date: '2026-12-20', typeId: 3, mealId: pho },
      { date: '2026-12-19', typeId: 2, mealId: congee },
    ]),
  );
  for (const [d, t] of [
    ['2026-12-19', 3],
    ['2026-12-20', 3],
    ['2026-12-19', 2],
  ] as const) {
    expect(slotAt(result, d, t)).toMatchObject({
      isOwnMeal: true,
      isAiSuggestion: false,
    });
  }
  expect(result.current.status).toBe('planned');
});

test('one name across two meal types makes sequential calls and one dish', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  putIdeas(result, [
    idea({ date: '2026-12-19', typeId: 2, name: 'Pho' }),
    idea({ date: '2026-12-19', typeId: 3, name: 'Pho' }),
  ]);
  let release!: () => void;
  saveAi.mockImplementationOnce(
    (body: any) =>
      new Promise((resolve) => {
        release = () =>
          resolve({ data: { id: 950, name: body.name, imageUrl: '' } });
      }),
  );
  saveAi.mockImplementationOnce(async (body: any) => ({
    data: { id: 950, name: body.name, imageUrl: '' },
  }));
  let res!: SaveResult;
  let pending!: Promise<void>;
  act(() => {
    pending = result.current.save().then((r) => {
      res = r;
    });
  });
  await waitFor(() => expect(saveAiCalls()).toHaveLength(1));
  expect(saveAiCalls()[0].typeId).toBe(2);
  await act(async () => {
    release();
    await pending;
  });
  expect(saveAiCalls().map((b) => b.typeId)).toEqual([2, 3]);
  expect(res.added).toBe(1);
  expect(slotAt(result, '2026-12-19', 2).mealId).toBe(950);
  expect(slotAt(result, '2026-12-19', 3).mealId).toBe(950);
});

test('a failed add commits nothing and keeps the added ones converted', async () => {
  serve(fullWeek(THU));
  const { result, onError } = await setup();
  putIdeas(result, [
    idea({ date: '2026-12-19', typeId: 3, name: 'Pho' }),
    idea({ date: '2026-12-19', typeId: 2, name: 'Congee' }),
  ]);
  saveAi.mockImplementation(async (body: any) => {
    if (body.name === 'Pho') throw new Error('down');
    return { data: { id: 960, name: body.name, imageUrl: '' } };
  });
  let res!: SaveResult;
  await act(async () => {
    res = await result.current.save();
  });
  expect(res).toEqual({ blocked: [], added: 1, saved: false });
  expect(commitPlans()).toBeUndefined();
  expect(onError).toHaveBeenCalledWith(
    "Couldn't add 1 new idea to your dishes. Try saving again.",
  );
  expect(slotAt(result, '2026-12-19', 2)).toMatchObject({
    mealId: 960,
    isOwnMeal: true,
  });
  expect(slotAt(result, '2026-12-19', 3)).toMatchObject({
    mealId: null,
    isAiSuggestion: true,
  });

  // try again: only Pho is added this time, then the week saves
  saveAi.mockImplementation(async (body: any) => ({
    data: { id: 961, name: body.name, imageUrl: '' },
  }));
  const before = saveAiCalls().length;
  await act(async () => {
    res = await result.current.save();
  });
  expect(
    saveAiCalls()
      .slice(before)
      .map((b) => b.name),
  ).toEqual(['Pho']);
  expect(res).toEqual({ blocked: [], added: 1, saved: true });
  expect(commitPlans()).toEqual(
    expect.arrayContaining([
      { date: '2026-12-19', typeId: 3, mealId: 961 },
      { date: '2026-12-19', typeId: 2, mealId: 960 },
    ]),
  );
});

test('ideas on past days are left alone', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  putIdeas(result, [idea({ date: '2026-12-16', typeId: 2, name: 'Old idea' })]);
  let res!: SaveResult;
  await act(async () => {
    res = await result.current.save();
  });
  expect(saveAiCalls()).toHaveLength(0);
  expect(res).toEqual({ blocked: [], added: 0, saved: true });
});

test('a nameless idea still blocks the save', async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  const nameless = idea({ date: '2026-12-19', typeId: 3, name: '' });
  putIdeas(result, [nameless]);
  let res!: SaveResult;
  await act(async () => {
    res = await result.current.save();
  });
  expect(res).toEqual({ blocked: [nameless], added: 0, saved: false });
  expect(saveAiCalls()).toHaveLength(0);
  expect(commitPlans()).toBeUndefined();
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

test("save sends each idea's cuisine, and null when the AI gave none", async () => {
  serve(fullWeek(THU));
  const { result } = await setup();
  putIdeas(result, [
    {
      ...idea({ date: '2026-12-19', typeId: 3, name: 'Pho' }),
      suggestionCuisine: 'vietnamese',
    },
    idea({ date: '2026-12-19', typeId: 2, name: 'Congee' }),
  ]);
  await act(async () => {
    await result.current.save();
  });
  expect(saveAiCalls()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'Pho', cuisine: 'vietnamese' }),
      expect.objectContaining({ name: 'Congee', cuisine: null }),
    ]),
  );
});

const key = (p: { date: string; typeId: number }) => `${p.date}-${p.typeId}`;

test('discard keeps prep slots the saved snapshot has no row for', async () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  serve(
    dates.flatMap((date, d) => [
      { ...row(date, 2, 300 + d), locked: true },
      row(date, 3, 400 + d),
    ]),
    prepPreview(dates),
  );
  const { result } = await setupAdmin();
  await act(() => result.current.shuffle(slotAt(result, '2026-12-17', 3)));
  expect(result.current.status).toBe('edited');
  act(() => result.current.discard());
  expect(result.current.status).toBe('planned');
  expect(slotAt(result, '2026-12-18', 1).prep).toBe('skipped');
  expect(slotAt(result, '2026-12-17', 3).mealId).toBe(400);
});

test('refreshPrepWeek after confirm in a draft week keeps the shuffled dinner', async () => {
  const pending = ['2026-12-17', '2026-12-18'].flatMap((date, d) => [
    { date, typeId: 1, mealId: null, prep: 'skipped' },
    { date, typeId: 2, mealId: null, prep: 'pending' },
    { date, typeId: 3, mealId: 500 + d, mealName: `Dinner ${d}` },
  ]);
  serve([], [...pending, ...draftFor(['2026-12-19', '2026-12-20'])]);
  const { result } = await setupAdmin();
  await act(() => result.current.shuffle(slotAt(result, '2026-12-17', 3)));
  const before = result.current.slots;

  // the server confirmed dish 77; a new preview would re-roll everything else
  const locked = ['2026-12-17', '2026-12-18'].map((date) => ({
    ...row(date, 2, 77),
    locked: true,
  }));
  serve(
    locked,
    ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].flatMap((date) => [
      { date, typeId: 1, mealId: null, prep: 'skipped' },
      { date, typeId: 2, mealId: 77, mealName: 'Meal 77', prep: 'locked' },
      { date, typeId: 3, mealId: 800, mealName: 'Rerolled' },
    ]),
  );
  await act(() => result.current.refreshPrepWeek('2026-12-14'));

  expect(slotAt(result, '2026-12-17', 3)).toMatchObject({
    mealId: 999,
    mealName: 'Swapped',
  });
  for (const date of ['2026-12-17', '2026-12-18']) {
    expect(slotAt(result, date, 2)).toMatchObject({ mealId: 77, prep: 'locked' });
    expect(slotAt(result, date, 1).prep).toBe('skipped');
  }
  // only Thu/Fri breakfast + lunch changed
  const changed = result.current.slots
    .filter((p, i) => p !== before[i])
    .map(key)
    .sort();
  expect(changed).toEqual([
    '2026-12-17-1',
    '2026-12-17-2',
    '2026-12-18-1',
    '2026-12-18-2',
  ]);
  expect(result.current.status).toBe('draft');
});

test('refreshPrepWeek after turn-off re-drafts Mon–Fri breakfast and lunch only', async () => {
  const dates = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const lockedLunches = ['2026-12-17', '2026-12-18'].map((date) => ({
    ...row(date, 2, 77),
    locked: true,
  }));
  serve([...dinnersAndWeekend(), ...lockedLunches], prepPreview(dates));
  const { result } = await setupAdmin();
  expect(result.current.status).toBe('planned');
  await act(() => result.current.shuffle(slotAt(result, '2026-12-19', 3)));
  const before = result.current.slots;

  // turned off: the locked lunches are gone; the preview drafts normal meals
  serve(dinnersAndWeekend(), draftFor(dates));
  await act(() => result.current.refreshPrepWeek('2026-12-14'));

  for (const date of ['2026-12-17', '2026-12-18'])
    for (const typeId of [1, 2]) {
      expect(slotAt(result, date, typeId).mealName).toMatch(/^Draft/);
      expect(slotAt(result, date, typeId).prep).toBeUndefined();
    }
  const changed = result.current.slots
    .filter((p, i) => p !== before[i])
    .map(key)
    .sort();
  expect(changed).toEqual([
    '2026-12-17-1',
    '2026-12-17-2',
    '2026-12-18-1',
    '2026-12-18-2',
  ]);
  expect(slotAt(result, '2026-12-19', 3).mealId).toBe(999);
  expect(result.current.status).toBe('edited');
  expect(result.current.dirtyKeys).toEqual(
    new Set([
      '2026-12-17-1',
      '2026-12-17-2',
      '2026-12-18-1',
      '2026-12-18-2',
      '2026-12-19-3',
    ]),
  );
});
