import {
  avoidedIngredientNames,
  createLatestOnlySaver,
  needsOnboarding,
  summarizePreferences,
} from './preferences';
import type { PreferenceOptions, PreferencesView } from '../api/preferences';

const options: PreferenceOptions = {
  enabled: true,
  dietTypes: [
    { value: 'none', emoji: '🍽️', label: 'No restrictions', caption: 'Show me everything', excludedTags: [] },
    { value: 'vegetarian', emoji: '🥗', label: 'Vegetarian', caption: 'No meat, poultry or seafood', excludedTags: ['pork', 'beef', 'other_meat', 'poultry', 'fish', 'shellfish'] },
    { value: 'halal_friendly', emoji: '☪️', label: 'Halal-friendly', caption: 'No pork, no alcohol', excludedTags: ['pork', 'alcohol'] },
  ],
  tags: [
    { value: 'pork', emoji: '🐷', label: 'Pork' },
    { value: 'shellfish', emoji: '🦐', label: 'Shellfish' },
    { value: 'nuts', emoji: '🥜', label: 'Nuts' },
  ],
};

const prefs = (over: Partial<PreferencesView> = {}): PreferencesView => ({
  dietType: 'none',
  avoidTags: [],
  avoidIngredients: [],
  hiddenMeals: [],
  onboardingCompletedAt: null,
  ...over,
});

describe('needsOnboarding', () => {
  it('is true when enabled and not completed', () => {
    expect(needsOnboarding(options, prefs())).toBe(true);
  });
  it('is false when disabled', () => {
    expect(needsOnboarding({ ...options, enabled: false }, prefs())).toBe(false);
  });
  it('is false when completed', () => {
    expect(
      needsOnboarding(options, prefs({ onboardingCompletedAt: '2026-12-12T00:00:00.000Z' })),
    ).toBe(false);
  });
});

describe('summarizePreferences', () => {
  it('summarizes diet and truncated avoid list', () => {
    const p = prefs({
      dietType: 'vegetarian',
      avoidTags: ['shellfish', 'nuts'],
      avoidIngredients: [
        { id: 1, name: 'Coriander' },
        { id: 2, name: 'Mushroom' },
      ],
    });
    expect(summarizePreferences(p, options)).toEqual({
      diet: '🥗 Vegetarian',
      avoid: 'no shellfish, nuts +2',
    });
  });
  it('returns null when nothing is set', () => {
    expect(summarizePreferences(prefs(), options)).toBeNull();
  });
  it('omits diet for none', () => {
    expect(summarizePreferences(prefs({ avoidTags: ['nuts'] }), options)).toEqual({
      diet: null,
      avoid: 'no nuts',
    });
  });
});

describe('avoidedIngredientNames', () => {
  const selected = [
    { id: 1, name: 'Pork', tags: ['pork' as const] },
    { id: 2, name: 'Coriander', tags: [] },
    { id: 3, name: 'Tofu', tags: [] },
  ];
  it('matches by diet-excluded tag', () => {
    expect(
      avoidedIngredientNames([selected[0], selected[2]], prefs({ dietType: 'halal_friendly' }), options),
    ).toEqual(['Pork']);
  });
  it('matches avoided ingredients', () => {
    expect(
      avoidedIngredientNames(selected, prefs({ avoidIngredients: [{ id: 2, name: 'Coriander' }] }), options),
    ).toEqual(['Coriander']);
  });
  it('matches by avoided tag', () => {
    expect(avoidedIngredientNames(selected, prefs({ avoidTags: ['pork'] }), options)).toEqual(['Pork']);
  });
});

describe('createLatestOnlySaver', () => {
  const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  it('only delivers the latest call result when responses arrive out of order', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const queue = [first, second];
    const onResult = jest.fn();
    const onError = jest.fn();
    const save = createLatestOnlySaver<number, string>(
      () => queue.shift()!.promise,
      onResult,
      onError,
    );
    save(1);
    save(2);
    second.resolve('second');
    first.resolve('first');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith('second');
    expect(onError).not.toHaveBeenCalled();
  });

  it('drops errors from superseded calls but reports the latest', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const queue = [first, second];
    const onResult = jest.fn();
    const onError = jest.fn();
    const save = createLatestOnlySaver<number, string>(
      () => queue.shift()!.promise,
      onResult,
      onError,
    );
    save(1);
    save(2);
    first.reject(new Error('old'));
    second.reject(new Error('new'));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(new Error('new'));
    expect(onResult).not.toHaveBeenCalled();
  });
});
