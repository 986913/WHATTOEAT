import { usePreferencesStore } from './usePreferencesStore';
import * as api from '../api/preferences';

jest.mock('../utils/axios', () => ({ __esModule: true, default: {} }));
jest.mock('../api/preferences');
const mockedApi = api as jest.Mocked<typeof api>;

const options = { enabled: true, dietTypes: [], tags: [] } as api.PreferenceOptions;
const prefsOf = (dietType: api.DietType) =>
  ({
    dietType,
    avoidTags: [],
    avoidIngredients: [],
    hiddenMeals: [],
    onboardingCompletedAt: null,
  }) as api.PreferencesView;

beforeEach(() => {
  jest.resetAllMocks();
  usePreferencesStore.getState().reset();
});

test('load stores options and prefs', async () => {
  mockedApi.fetchOptions.mockResolvedValue(options);
  mockedApi.fetchMine.mockResolvedValue(prefsOf('vegan'));
  await usePreferencesStore.getState().load();
  const s = usePreferencesStore.getState();
  expect(s.loaded).toBe(true);
  expect(s.prefs?.dietType).toBe('vegan');
});

test('reset clears state so the next user loads afresh', async () => {
  mockedApi.fetchOptions.mockResolvedValue(options);
  mockedApi.fetchMine.mockResolvedValue(prefsOf('vegan'));
  await usePreferencesStore.getState().load();

  usePreferencesStore.getState().reset();

  expect(usePreferencesStore.getState()).toMatchObject({
    options: null,
    prefs: null,
    loaded: false,
  });
});

test("a load started before reset does not restore the old user's prefs", async () => {
  let resolveMine!: (p: api.PreferencesView) => void;
  mockedApi.fetchOptions.mockResolvedValue(options);
  mockedApi.fetchMine.mockReturnValue(
    new Promise((r) => {
      resolveMine = r;
    }),
  );
  const pending = usePreferencesStore.getState().load();

  usePreferencesStore.getState().reset();
  resolveMine(prefsOf('vegan'));
  await pending;

  expect(usePreferencesStore.getState().prefs).toBeNull();
  expect(usePreferencesStore.getState().loaded).toBe(false);
});
