import {
  avoidedIngredientNames,
  createSerialSaver,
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

describe('createSerialSaver', () => {
  const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  it('sends one save at a time and only the newest queued value next', async () => {
    const first = deferred<string>();
    const last = deferred<string>();
    const save = jest
      .fn<Promise<string>, [number]>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(last.promise);
    const onResult = jest.fn();
    const onError = jest.fn();
    const saver = createSerialSaver(save, onResult, onError);

    saver(1);
    saver(2);
    saver(3);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith(1);
    expect(saver.isIdle()).toBe(false);

    first.resolve('r1');
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(3);
    expect(onResult).toHaveBeenLastCalledWith('r1', true);

    last.resolve('r3');
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(onResult).toHaveBeenLastCalledWith('r3', false);
    expect(onError).not.toHaveBeenCalled();
    expect(saver.isIdle()).toBe(true);
  });

  it('drops the queued value and reports the error when a save fails', async () => {
    const first = deferred<string>();
    const save = jest.fn<Promise<string>, [number]>().mockReturnValueOnce(first.promise);
    const onResult = jest.fn();
    const onError = jest.fn();
    const saver = createSerialSaver(save, onResult, onError);

    saver(1);
    saver(2);
    first.reject(new Error('boom'));
    await flush();

    expect(save).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(new Error('boom'));
    expect(onResult).not.toHaveBeenCalled();
    expect(saver.isIdle()).toBe(true);
  });

  it('treats a synchronous throw as a failed save', async () => {
    const onError = jest.fn();
    const saver = createSerialSaver(
      () => {
        throw new Error('sync');
      },
      jest.fn(),
      onError,
    );
    saver(1);
    await flush();
    expect(onError).toHaveBeenCalledWith(new Error('sync'));
    expect(saver.isIdle()).toBe(true);
  });
});
