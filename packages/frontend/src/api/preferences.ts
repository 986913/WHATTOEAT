import axios from '../utils/axios';
import { localToday } from '../utils/date';

export type DietType =
  | 'none'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'halal_friendly';

export type FoodTag =
  | 'pork'
  | 'beef'
  | 'other_meat'
  | 'poultry'
  | 'fish'
  | 'shellfish'
  | 'dairy'
  | 'egg'
  | 'nuts'
  | 'gluten'
  | 'alcohol';

export type Cuisine =
  | 'chinese'
  | 'japanese'
  | 'korean'
  | 'thai'
  | 'vietnamese'
  | 'indian'
  | 'middle_eastern'
  | 'italian'
  | 'french'
  | 'mediterranean'
  | 'mexican'
  | 'latin_american'
  | 'american'
  | 'other';

/** "Okay" is the default and is never stored: no entry means okay. */
export type CuisineLevel = 'love' | 'never';

export type CuisinePref = { cuisine: Cuisine; level: CuisineLevel };

export type PreferencesView = {
  dietType: DietType;
  avoidTags: FoodTag[];
  cuisines: CuisinePref[];
  hiddenMeals: { id: number; name: string; imageUrl: string }[];
  /** ISO timestamp (serialized Date), null until onboarding is completed */
  onboardingCompletedAt: string | null;
};

export type PreferenceOptions = {
  dietTypes: {
    value: DietType;
    emoji: string;
    label: string;
    caption: string;
    excludedTags: FoodTag[];
  }[];
  tags: { value: FoodTag; emoji: string; label: string }[];
  /** The cuisines a user can rate; 'other' is never listed here. */
  cuisines: { value: Cuisine; emoji: string; label: string }[];
};

export type DraftPlan = {
  date: string;
  typeId: number;
  mealId: number | null;
  noMatch?: boolean;
  mealName?: string;
  mealVideoUrl?: string;
  mealImageUrl?: string;
  mealIngredients?: { id: number; name: string }[];
  isOwnMeal?: boolean;
};

export type SlotReplacement = {
  planId: number;
  date: string;
  typeId: number;
  previousMealId: number;
  /** null = the row was removed because no eligible meal exists */
  newMeal: DraftPlan | null;
};

export type SyncResult = {
  replacedPlans: number;
  removedPlans: number;
  replacements: SlotReplacement[];
};

export type PreferencesDraft = {
  dietType: DietType;
  avoidTags: FoodTag[];
  /** Omitted (onboarding): the server keeps the saved cuisine ratings. */
  cuisines?: CuisinePref[];
};

export type PreferencesWithSync = {
  preferences: PreferencesView;
  sync: SyncResult;
};

export type PreviewCount = {
  total: number;
  byType: Record<1 | 2 | 3, number>;
};

export const fetchOptions = async (): Promise<PreferenceOptions> =>
  (await axios.get('/preferences/options')).data;

export const fetchMine = async (): Promise<PreferencesView> =>
  (await axios.get('/preferences/me')).data;

// `today` (the browser's local date) is the server's cutoff for rewriting
// saved plans, so it matches the Today page rather than the server's UTC date.
export const savePreferences = async (
  draft: PreferencesDraft,
  completeOnboarding?: boolean,
): Promise<PreferencesWithSync> =>
  (
    await axios.put('/preferences/me', {
      ...draft,
      completeOnboarding,
      today: localToday(),
    })
  ).data;

export const hideMeal = async (mealId: number): Promise<PreferencesWithSync> =>
  (
    await axios.post(`/preferences/me/hidden-meals/${mealId}`, {
      today: localToday(),
    })
  ).data;

export const unhideMeal = async (
  mealId: number,
): Promise<{ preferences: PreferencesView }> =>
  (await axios.delete(`/preferences/me/hidden-meals/${mealId}`)).data;

export const previewCount = async (
  draft: PreferencesDraft,
): Promise<PreviewCount> =>
  (await axios.post('/preferences/preview-count', draft)).data;

export const upsertSlot = async (slot: {
  date: string;
  typeId: number;
  mealId: number;
}): Promise<DraftPlan> => (await axios.put('/plans/me/slot', slot)).data;
