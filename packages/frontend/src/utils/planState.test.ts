import type { MealCardPlan } from '../types/plan';
import {
  commitPayload,
  getDirtyKeys,
  getPlanStatus,
  hasSavedPlan,
  unresolvedSuggestions,
} from './planState';

const TODAY = '2026-12-17';
const s = (
  date: string,
  typeId: number,
  mealId: number | null,
  extra: Partial<MealCardPlan> = {},
): MealCardPlan => ({
  date,
  typeId,
  mealId,
  ...extra,
});

const SAVED = [
  s('2026-12-16', 1, 1),
  s('2026-12-17', 1, 2),
  s('2026-12-18', 2, 3),
];

test('draft when nothing saved from today on', () => {
  const saved = [s('2026-12-15', 1, 1), s('2026-12-15', 2, 2)];
  expect(hasSavedPlan(saved, TODAY)).toBe(false);
  expect(getPlanStatus(saved, saved, TODAY)).toBe('draft');
});

test('planned when slots equal saved', () => {
  expect(getPlanStatus(SAVED, SAVED, TODAY)).toBe('planned');
  expect(getDirtyKeys(SAVED, SAVED, TODAY).size).toBe(0);
});

test('edited when one editable slot changed', () => {
  const slots = SAVED.map((p) =>
    p.date === '2026-12-18' ? { ...p, mealId: 9 } : p,
  );
  expect(getPlanStatus(slots, SAVED, TODAY)).toBe('edited');
  expect(getDirtyKeys(slots, SAVED, TODAY)).toEqual(new Set(['2026-12-18-2']));
});

test('a newly filled empty slot is dirty', () => {
  const slots = [...SAVED, s('2026-12-19', 3, 7)];
  expect(getDirtyKeys(slots, SAVED, TODAY)).toEqual(new Set(['2026-12-19-3']));
});

test('past slots never dirty', () => {
  const slots = SAVED.map((p) =>
    p.date === '2026-12-16' ? { ...p, mealId: 9 } : p,
  );
  expect(getPlanStatus(slots, SAVED, TODAY)).toBe('planned');
});

test('no dirty keys in a draft', () => {
  const draft = [s('2026-12-17', 1, 4)];
  expect(getDirtyKeys(draft, [], TODAY).size).toBe(0);
});

test('commitPayload excludes past, noMatch, skeleton and keeps unchanged slots', () => {
  const slots = [
    s('2026-12-15', 1, 1),
    s('2026-12-16', 2, 2),
    s('2026-12-18', 1, 5),
    s('2026-12-17', 3, 4),
    s('2026-12-17', 2, null, { noMatch: true }),
    s('2026-12-19', 1, null, { isSkeleton: true }),
  ];
  expect(commitPayload(slots, TODAY)).toEqual([
    { date: '2026-12-17', typeId: 3, mealId: 4 },
    { date: '2026-12-18', typeId: 1, mealId: 5 },
  ]);
});

test('unresolvedSuggestions returns editable AI ideas with no meal', () => {
  const idea = s('2026-12-18', 2, null, {
    isAiSuggestion: true,
    mealName: 'Pho',
  });
  const slots = [
    s('2026-12-16', 2, null, { isAiSuggestion: true }),
    idea,
    s('2026-12-18', 3, 8, { isAiSuggestion: true }),
  ];
  expect(unresolvedSuggestions(slots, TODAY)).toEqual([idea]);
});

const LOCKED = [
  s('2026-12-21', 2, 9, { prep: 'locked' }),
  s('2026-12-22', 2, 9, { prep: 'locked' }),
];

test('hasSavedPlan is false when only locked lunches are saved', () => {
  expect(hasSavedPlan(LOCKED, TODAY)).toBe(false);
  expect(hasSavedPlan([...LOCKED, s('2026-12-23', 3, 4)], TODAY)).toBe(true);
});

test('getPlanStatus is draft with only locked lunches saved', () => {
  expect(getPlanStatus([...LOCKED, s('2026-12-23', 3, 4)], LOCKED, TODAY)).toBe(
    'draft',
  );
});

test('commitPayload sends locked lunches and never skipped or pending slots', () => {
  const slots = [
    s('2026-12-21', 2, 9, { prep: 'locked' }),
    s('2026-12-22', 2, null, { prep: 'skipped' }),
    s('2026-12-23', 2, null, { prep: 'pending' }),
    s('2026-12-23', 3, 4),
  ];
  expect(commitPayload(slots, TODAY)).toEqual([
    { date: '2026-12-21', typeId: 2, mealId: 9 },
    { date: '2026-12-23', typeId: 3, mealId: 4 },
  ]);
});
