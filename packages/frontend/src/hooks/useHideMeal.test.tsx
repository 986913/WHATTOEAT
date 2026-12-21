import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import axios from '../utils/axios';
import * as api from '../api/preferences';
import { useHideMeal } from './useHideMeal';
import type { MealCardPlan } from '../types/plan';

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));
jest.mock('../api/preferences');
const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedApi = api as jest.Mocked<typeof api>;

const PREP = 42;
const WEEKDAYS = [
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
];

/** a draft week: the prep dish locked at Mon–Fri lunch, and once at Sat dinner */
const draft: MealCardPlan[] = [
  ...WEEKDAYS.map((date) => ({
    date,
    typeId: 2,
    mealId: PREP,
    mealName: 'Curry',
    prep: 'locked' as const,
  })),
  { date: '2026-12-26', typeId: 3, mealId: PREP, mealName: 'Curry' },
];

const renderHide = () =>
  renderHook(() => {
    const [plans, setPlans] = useState(draft);
    const hide = useHideMeal({
      plans,
      setPlans,
      isSaved: false,
      reloadSaved: jest.fn(),
      onError: jest.fn(),
    });
    return { plans, hide };
  });

beforeEach(() => {
  jest.resetAllMocks();
  mockedApi.hideMeal.mockResolvedValue({
    preferences: {} as api.PreferencesView,
    sync: { replacedPlans: 0, removedPlans: 0, replacements: [] },
  });
  mockedAxios.post.mockResolvedValue({
    data: { mealId: 7, mealName: 'Salad' },
  });
});

test.each([
  ['a locked lunch', 0],
  ['the unlocked dinner', 5],
])(
  'hiding the prep dish from %s in a draft week keeps the locked lunches',
  async (_, clicked) => {
    const { result } = renderHide();
    await act(async () => result.current.hide.onHideFor(draft[clicked])!());

    const plans = result.current.plans;
    for (const p of plans.filter((s) => s.typeId === 2)) {
      expect(p).toMatchObject({ mealId: PREP, prep: 'locked' });
    }
    expect(plans.find((p) => p.typeId === 3)).toMatchObject({
      mealId: 7,
      mealName: 'Salad',
    });
    // one replace-meal call: the dinner only
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    expect(mockedAxios.post).toHaveBeenCalledWith('/plans/replace-meal', {
      typeId: 3,
      excludeMealId: PREP,
    });
  },
);
