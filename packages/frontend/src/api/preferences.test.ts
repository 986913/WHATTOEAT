import { hideMeal, savePreferences } from './preferences';
import axios from '../utils/axios';

jest.mock('../utils/axios', () => ({
  __esModule: true,
  default: { put: jest.fn(), post: jest.fn() },
}));
const mockedAxios = axios as jest.Mocked<typeof axios>;

beforeEach(() => {
  jest.resetAllMocks();
  // 23:30 local: the server (UTC) may already be on the next day
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 12, 23, 30));
});
afterEach(() => jest.useRealTimers());

test("savePreferences sends the browser's local date as today", async () => {
  mockedAxios.put.mockResolvedValue({ data: 'ok' });
  const draft = { dietType: 'vegan' as const, avoidTags: [], avoidIngredientIds: [1] };

  await expect(savePreferences(draft, true)).resolves.toBe('ok');

  expect(mockedAxios.put).toHaveBeenCalledWith('/preferences/me', {
    ...draft,
    completeOnboarding: true,
    today: '2026-12-12',
  });
});

test("hideMeal sends the browser's local date as today", async () => {
  mockedAxios.post.mockResolvedValue({ data: 'ok' });

  await expect(hideMeal(5)).resolves.toBe('ok');

  expect(mockedAxios.post).toHaveBeenCalledWith('/preferences/me/hidden-meals/5', {
    today: '2026-12-12',
  });
});
