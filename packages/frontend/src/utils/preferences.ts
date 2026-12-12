import type {
  FoodTag,
  PreferenceOptions,
  PreferencesView,
} from '../api/preferences';

export const needsOnboarding = (
  options: PreferenceOptions,
  prefs: PreferencesView,
): boolean => options.enabled && prefs.onboardingCompletedAt === null;

export const summarizePreferences = (
  prefs: PreferencesView,
  options: PreferenceOptions,
): { diet: string | null; avoid: string | null } | null => {
  const diet =
    prefs.dietType === 'none'
      ? null
      : (() => {
          const d = options.dietTypes.find((x) => x.value === prefs.dietType);
          return d ? `${d.emoji} ${d.label}` : null;
        })();

  const items = [
    ...options.tags
      .filter((t) => prefs.avoidTags.includes(t.value))
      .map((t) => t.label.toLowerCase()),
    ...prefs.avoidIngredients.map((i) => i.name),
  ];
  const rest = items.length - 2;
  const avoid =
    items.length === 0
      ? null
      : `no ${items.slice(0, 2).join(', ')}${rest > 0 ? ` +${rest}` : ''}`;

  return diet === null && avoid === null ? null : { diet, avoid };
};

export const avoidedIngredientNames = (
  selected: { id: number; name: string; tags: FoodTag[] }[],
  prefs: PreferencesView,
  options: PreferenceOptions,
): string[] => {
  const dietTags =
    options.dietTypes.find((d) => d.value === prefs.dietType)?.excludedTags ??
    [];
  const excludedTags = new Set<FoodTag>([...dietTags, ...prefs.avoidTags]);
  const avoidedIds = new Set(prefs.avoidIngredients.map((i) => i.id));
  return selected
    .filter(
      (ing) =>
        avoidedIds.has(ing.id) || ing.tags.some((t) => excludedTags.has(t)),
    )
    .map((ing) => ing.name);
};

/** Only the most recent call's outcome reaches onResult/onError. */
export const createLatestOnlySaver = <T, R>(
  save: (v: T) => Promise<R>,
  onResult: (r: R) => void,
  onError: (e: unknown) => void,
): ((v: T) => void) => {
  let latest = 0;
  return (v) => {
    const call = ++latest;
    save(v).then(
      (r) => {
        if (call === latest) onResult(r);
      },
      (e) => {
        if (call === latest) onError(e);
      },
    );
  };
};
