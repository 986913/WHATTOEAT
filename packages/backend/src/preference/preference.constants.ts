export enum FoodTag {
  PORK = 'pork',
  BEEF = 'beef',
  OTHER_MEAT = 'other_meat',
  POULTRY = 'poultry',
  FISH = 'fish',
  SHELLFISH = 'shellfish',
  DAIRY = 'dairy',
  EGG = 'egg',
  NUTS = 'nuts',
  GLUTEN = 'gluten',
  ALCOHOL = 'alcohol',
}

export enum DietType {
  NONE = 'none',
  VEGETARIAN = 'vegetarian',
  VEGAN = 'vegan',
  PESCATARIAN = 'pescatarian',
  HALAL_FRIENDLY = 'halal_friendly',
}

const VEGETARIAN_EXCLUDED: FoodTag[] = [
  FoodTag.PORK,
  FoodTag.BEEF,
  FoodTag.OTHER_MEAT,
  FoodTag.POULTRY,
  FoodTag.FISH,
  FoodTag.SHELLFISH,
];

export const DIET_RULES: Record<DietType, FoodTag[]> = {
  [DietType.NONE]: [],
  [DietType.VEGETARIAN]: VEGETARIAN_EXCLUDED,
  [DietType.VEGAN]: [...VEGETARIAN_EXCLUDED, FoodTag.DAIRY, FoodTag.EGG],
  [DietType.PESCATARIAN]: [
    FoodTag.PORK,
    FoodTag.BEEF,
    FoodTag.OTHER_MEAT,
    FoodTag.POULTRY,
  ],
  [DietType.HALAL_FRIENDLY]: [FoodTag.PORK, FoodTag.ALCOHOL],
};

export const DIET_COPY: Record<
  DietType,
  { emoji: string; label: string; caption: string }
> = {
  [DietType.NONE]: {
    emoji: '🍽️',
    label: 'No restrictions',
    caption: 'Show me everything',
  },
  [DietType.VEGETARIAN]: {
    emoji: '🥗',
    label: 'Vegetarian',
    caption: 'No meat, poultry or seafood',
  },
  [DietType.VEGAN]: {
    emoji: '🌱',
    label: 'Vegan',
    caption: 'No animal products',
  },
  [DietType.PESCATARIAN]: {
    emoji: '🐟',
    label: 'Pescatarian',
    caption: 'Fish ok, no other meat',
  },
  [DietType.HALAL_FRIENDLY]: {
    emoji: '☪️',
    label: 'Halal-friendly',
    caption: 'No pork, no alcohol',
  },
};

export const TAG_COPY: Record<FoodTag, { emoji: string; label: string }> = {
  [FoodTag.PORK]: { emoji: '🐷', label: 'Pork' },
  [FoodTag.BEEF]: { emoji: '🐄', label: 'Beef' },
  [FoodTag.OTHER_MEAT]: { emoji: '🍖', label: 'Other meat' },
  [FoodTag.POULTRY]: { emoji: '🍗', label: 'Poultry' },
  [FoodTag.FISH]: { emoji: '🐟', label: 'Fish' },
  [FoodTag.SHELLFISH]: { emoji: '🦐', label: 'Shellfish' },
  [FoodTag.DAIRY]: { emoji: '🥛', label: 'Dairy' },
  [FoodTag.EGG]: { emoji: '🥚', label: 'Egg' },
  [FoodTag.NUTS]: { emoji: '🥜', label: 'Nuts' },
  [FoodTag.GLUTEN]: { emoji: '🌾', label: 'Gluten' },
  [FoodTag.ALCOHOL]: { emoji: '🍷', label: 'Alcohol' },
};

export const TAG_ORDER: FoodTag[] = [
  FoodTag.PORK,
  FoodTag.BEEF,
  FoodTag.OTHER_MEAT,
  FoodTag.POULTRY,
  FoodTag.FISH,
  FoodTag.SHELLFISH,
  FoodTag.DAIRY,
  FoodTag.EGG,
  FoodTag.NUTS,
  FoodTag.GLUTEN,
  FoodTag.ALCOHOL,
];

/**
 * One cuisine per meal. `OTHER` is never listed in the preferences UI.
 * Member order matches the DB enum, where new values are appended so the
 * ALTER stays instant; CUISINE_ORDER is the display order.
 */
export enum Cuisine {
  CHINESE = 'chinese',
  JAPANESE = 'japanese',
  KOREAN = 'korean',
  THAI = 'thai',
  VIETNAMESE = 'vietnamese',
  INDIAN = 'indian',
  MIDDLE_EASTERN = 'middle_eastern',
  ITALIAN = 'italian',
  MEDITERRANEAN = 'mediterranean',
  MEXICAN = 'mexican',
  AMERICAN = 'american',
  OTHER = 'other',
  FRENCH = 'french',
  LATIN_AMERICAN = 'latin_american',
}

/** Stored levels. "Okay" is the default and has no row. */
export enum CuisineLevel {
  LOVE = 'love',
  NEVER = 'never',
}

/** A Love cuisine's meals are this many times as likely in random picks. */
export const LOVE_WEIGHT = 3;

export const CUISINE_COPY: Record<Cuisine, { emoji: string; label: string }> = {
  [Cuisine.CHINESE]: { emoji: '🥟', label: 'Chinese' },
  [Cuisine.JAPANESE]: { emoji: '🍣', label: 'Japanese' },
  [Cuisine.KOREAN]: { emoji: '🍲', label: 'Korean' },
  [Cuisine.THAI]: { emoji: '🍜', label: 'Thai' },
  [Cuisine.VIETNAMESE]: { emoji: '🥢', label: 'Vietnamese' },
  [Cuisine.INDIAN]: { emoji: '🍛', label: 'Indian' },
  [Cuisine.MIDDLE_EASTERN]: { emoji: '🧆', label: 'Middle Eastern' },
  [Cuisine.ITALIAN]: { emoji: '🍝', label: 'Italian' },
  [Cuisine.FRENCH]: { emoji: '🥐', label: 'French' },
  [Cuisine.MEDITERRANEAN]: { emoji: '🫒', label: 'Mediterranean' },
  [Cuisine.MEXICAN]: { emoji: '🌮', label: 'Mexican' },
  [Cuisine.LATIN_AMERICAN]: { emoji: '🫓', label: 'Latin American' },
  [Cuisine.AMERICAN]: { emoji: '🍔', label: 'American' },
  [Cuisine.OTHER]: { emoji: '🍽️', label: 'Other' },
};

/** Display order: every value, `OTHER` last. */
export const CUISINE_ORDER: Cuisine[] = [
  Cuisine.CHINESE,
  Cuisine.JAPANESE,
  Cuisine.KOREAN,
  Cuisine.THAI,
  Cuisine.VIETNAMESE,
  Cuisine.INDIAN,
  Cuisine.MIDDLE_EASTERN,
  Cuisine.ITALIAN,
  Cuisine.FRENCH,
  Cuisine.MEDITERRANEAN,
  Cuisine.MEXICAN,
  Cuisine.LATIN_AMERICAN,
  Cuisine.AMERICAN,
  Cuisine.OTHER,
];

/** The cuisines a user can rate (every one with at least one system meal). */
export const LISTED_CUISINES: Cuisine[] = CUISINE_ORDER.filter(
  (c) => c !== Cuisine.OTHER,
);
