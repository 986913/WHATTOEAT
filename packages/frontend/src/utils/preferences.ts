import type {
  Cuisine,
  CuisineLevel,
  FoodTag,
  PreferenceOptions,
  PreferencesView,
} from "../api/preferences";

export const needsOnboarding = (prefs: PreferencesView): boolean =>
  prefs.onboardingCompletedAt === null;

/** First two items, then " +n" for the rest; null when empty. */
const truncated = (prefix: string, items: string[]): string | null => {
  if (items.length === 0) return null;
  const rest = items.length - 2;
  return `${prefix}${items.slice(0, 2).join(", ")}${rest > 0 ? ` +${rest}` : ""}`;
};

export type PreferenceSummary = {
  diet: string | null;
  avoid: string | null;
  love: string | null;
  never: string | null;
};

export const summarizePreferences = (
  prefs: PreferencesView,
  options: PreferenceOptions,
): PreferenceSummary | null => {
  const diet =
    prefs.dietType === "none"
      ? null
      : (() => {
          const d = options.dietTypes.find((x) => x.value === prefs.dietType);
          return d ? d.label : null;
        })();

  const avoid = truncated(
    "no ",
    options.tags
      .filter((t) => prefs.avoidTags.includes(t.value))
      .map((t) => t.label.toLowerCase()),
  );

  // `?? []`: during a deploy the new web app can briefly read the old API
  const rated = prefs.cuisines ?? [];
  const cuisineLabels = (level: CuisineLevel) =>
    (options.cuisines ?? [])
      .filter((c) =>
        rated.some((r) => r.cuisine === c.value && r.level === level),
      )
      .map((c) => c.label);
  const love = truncated("♥ ", cuisineLabels("love"));
  const never = truncated("no ", cuisineLabels("never"));

  return diet === null && avoid === null && love === null && never === null
    ? null
    : { diet, avoid, love, never };
};

/** Choices for a dish's cuisine: the rated list plus the hidden "Other". */
export const cuisineChoices = (
  options: PreferenceOptions,
): { value: Cuisine; label: string }[] => [
  ...(options.cuisines ?? []).map(({ value, label }) => ({ value, label })),
  { value: "other", label: "Other" },
];

export const avoidedIngredientNames = (
  selected: { id: number; name: string; tags: FoodTag[] }[],
  prefs: PreferencesView,
  options: PreferenceOptions,
): string[] => {
  const dietTags =
    options.dietTypes.find((d) => d.value === prefs.dietType)?.excludedTags ??
    [];
  const excludedTags = new Set<FoodTag>([...dietTags, ...prefs.avoidTags]);
  return selected
    .filter((ing) => ing.tags.some((t) => excludedTags.has(t)))
    .map((ing) => ing.name);
};

export type SerialSaver<T> = {
  (v: T): void;
  /** true when nothing is in flight or queued */
  isIdle: () => boolean;
};

/**
 * Single-flight saver: at most one save is in flight. Values passed while one
 * is running are coalesced and only the newest is sent once it settles, so the
 * server applies saves in click order and the last click wins.
 *
 * - onResult runs for every success, in order; `pending` says whether a newer
 *   value is queued (i.e. this result is not the final state yet).
 * - On error the queued value is dropped and onError runs; the caller should
 *   re-read the server state.
 */
export const createSerialSaver = <T, R>(
  save: (v: T) => Promise<R>,
  onResult: (r: R, pending: boolean) => void,
  onError: (e: unknown) => void,
): SerialSaver<T> => {
  let inFlight = false;
  let queued: { v: T } | null = null;

  const run = (v: T) => {
    inFlight = true;
    new Promise<R>((resolve) => resolve(save(v))).then(
      (r) => {
        const next = queued;
        queued = null;
        if (next) run(next.v);
        else inFlight = false;
        onResult(r, next !== null);
      },
      (e) => {
        queued = null;
        inFlight = false;
        onError(e);
      },
    );
  };

  const saver = (v: T) => {
    if (inFlight) queued = { v };
    else run(v);
  };
  saver.isIdle = () => !inFlight && queued === null;
  return saver;
};
