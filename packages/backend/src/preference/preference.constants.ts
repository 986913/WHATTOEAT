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
