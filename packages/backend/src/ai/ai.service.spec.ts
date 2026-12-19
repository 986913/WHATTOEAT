import { AiService } from './ai.service';

jest.mock('uuid', () => ({ v4: () => 'uuid' }));

const create = jest.fn<Promise<unknown>, [StreamArgs]>();
const stream = jest.fn<unknown, [StreamArgs]>();
jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    messages: { create, stream },
  })),
}));

const CONSTRAINTS = {
  dietLabel: 'Vegetarian',
  dietExcludedTagLabels: ['Pork'],
  avoidLabels: ['Nuts'],
  neverCuisineLabels: [] as string[],
  lovedCuisineLabels: [] as string[],
};

type StreamArgs = {
  system: string;
  messages: { content: string }[];
};

function runGeneration(
  service: unknown,
  taskId: string,
  userId: number,
  prompt: string | undefined,
  startDate?: string,
  days?: number,
): Promise<void> {
  return (
    service as {
      runGeneration: (
        t: string,
        u: number,
        p: string | undefined,
        s?: string,
        d?: number,
      ) => Promise<void>;
    }
  ).runGeneration(taskId, userId, prompt, startDate, days);
}

function makeService() {
  const planService = {
    getEligibleMealsByType: jest.fn().mockImplementation((typeId: number) =>
      Promise.resolve(
        typeId === 1
          ? [
              {
                id: 7,
                name: 'Oats',
                cuisine: 'chinese',
                creator: null,
                ingredients: [],
              },
            ]
          : [],
      ),
    ),
    getMealsByTypeForUser: jest.fn(),
  };
  const preferenceService = {
    describeForPrompt: jest.fn().mockResolvedValue(CONSTRAINTS),
  };
  const redis = {
    publish: jest.fn(),
    setTaskStatus: jest.fn(),
  };
  const config = { get: jest.fn().mockReturnValue('') };
  const service = new AiService(
    config as any,
    planService as any,
    redis as any,
    preferenceService as any,
  );
  return { service, planService, preferenceService, redis };
}

describe('AiService preferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('regenerateMeal uses the eligible pool and passes the constraints block', async () => {
    const { service, planService, preferenceService } = makeService();
    create.mockResolvedValue({
      content: [
        { type: 'text', text: '"mealId":7,"name":"Oats","reason":"x"}' },
      ],
    });

    const res = await service.regenerateMeal(1, 1, '2026-01-01', '');

    expect(planService.getEligibleMealsByType).toHaveBeenCalledWith(1, 1);
    expect(planService.getMealsByTypeForUser).not.toHaveBeenCalled();
    expect(preferenceService.describeForPrompt).toHaveBeenCalledWith(1);
    const system = create.mock.calls[0][0].system;
    expect(system).toContain('Oats (id:7)');
    expect(system).toContain('HARD CONSTRAINTS');
    expect(system).toContain('- Diet: Vegetarian — never include: Pork');
    expect(system).toContain('- Never include: Nuts');
    expect(res.mealId).toBe(7);
  });

  it('runGeneration builds the pool from getEligibleMealsByType and adds constraints', async () => {
    const { service, planService, redis } = makeService();
    stream.mockReturnValue((async function* () {})());

    await runGeneration(service, 't1', 1, undefined);

    expect(planService.getEligibleMealsByType).toHaveBeenCalledTimes(3);
    expect(planService.getMealsByTypeForUser).not.toHaveBeenCalled();
    const args = stream.mock.calls[0][0];
    expect(args.system).toContain('Breakfast: Oats (id:7)');
    expect(args.system).not.toContain('Lunch:');
    expect(args.system).toContain('HARD CONSTRAINTS');
    expect(args.messages[0].content).toContain(
      'USER PREFERENCE: (none — rely on saved preferences)',
    );
    expect(redis.setTaskStatus).toHaveBeenCalledWith('t1', 'done');
  });

  it('runGeneration plans the given number of days from startDate', async () => {
    const { service } = makeService();
    stream.mockReturnValue((async function* () {})());

    await runGeneration(service, 't3', 1, undefined, '2026-12-19', 9);

    const content = stream.mock.calls[0][0].messages[0].content;
    expect(content).toContain('2026-12-19');
    expect(content).toContain('2026-12-27');
    expect(content).not.toContain('2026-12-28');
  });

  it('runGeneration defaults to 7 days', async () => {
    const { service } = makeService();
    stream.mockReturnValue((async function* () {})());

    await runGeneration(service, 't4', 1, undefined, '2026-12-14');

    const content = stream.mock.calls[0][0].messages[0].content;
    expect(content).toContain('2026-12-20');
    expect(content).not.toContain('2026-12-21');
  });

  it('omits the constraints block when describeForPrompt returns null', async () => {
    const { service, preferenceService } = makeService();
    preferenceService.describeForPrompt.mockResolvedValue(null);
    stream.mockReturnValue((async function* () {})());

    await runGeneration(service, 't2', 1, 'spicy');

    expect(stream.mock.calls[0][0].system).not.toContain('HARD CONSTRAINTS');
  });

  it('enrichDay drops a mealId that is not in the eligible pool', async () => {
    const { service } = makeService();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const pool = new Map([
      [1, [{ id: 7, name: 'Oats', creator: null, ingredients: [] }]],
    ]);
    const day = {
      date: '2026-12-14',
      meals: [
        { typeId: 1, mealId: 7 },
        {
          typeId: 1,
          mealId: 99,
          suggestion: { name: '', ingredients: [] },
        },
      ],
    };

    const res = await (
      service as unknown as {
        enrichDay: (
          d: typeof day,
          p: typeof pool,
        ) => Promise<{ meals: { mealId: number | null; mealName?: string }[] }>;
      }
    ).enrichDay(day, pool);

    expect(res.meals[0]).toEqual(
      expect.objectContaining({ mealId: 7, mealName: 'Oats' }),
    );
    expect(res.meals[1].mealId).toBeNull();
    expect(res.meals[1].mealName).toBeUndefined();
  });

  describe('cuisine', () => {
    const withLoved = {
      ...CONSTRAINTS,
      lovedCuisineLabels: ['Chinese'],
    };

    it('pool lines carry no cuisine for a user without cuisine settings', async () => {
      const { service } = makeService();
      stream.mockReturnValue((async function* () {})());

      await runGeneration(service, 't5', 1, undefined);

      const system = stream.mock.calls[0][0].system;
      expect(system).toContain('Breakfast: Oats (id:7)');
      expect(system).not.toContain('Oats (id:7, chinese)');
    });

    it('pool lines carry cuisines for a user with cuisine settings', async () => {
      const { service, preferenceService } = makeService();
      preferenceService.describeForPrompt.mockResolvedValue(withLoved);
      stream.mockReturnValue((async function* () {})());

      await runGeneration(service, 't6', 1, undefined);

      const system = stream.mock.calls[0][0].system;
      expect(system).toContain('Breakfast: Oats (id:7, chinese)');
      expect(system).toContain(
        'Preferred cuisines (favor these, but keep some variety): Chinese',
      );
    });

    it('regenerateMeal pool carries cuisines for a user with cuisine settings', async () => {
      const { service, preferenceService } = makeService();
      preferenceService.describeForPrompt.mockResolvedValue(withLoved);
      create.mockResolvedValue({
        content: [
          { type: 'text', text: '"mealId":7,"name":"Oats","reason":"x"}' },
        ],
      });

      await service.regenerateMeal(1, 1, '2026-01-01', '');

      expect(create.mock.calls[0][0].system).toContain('Oats (id:7, chinese)');
    });

    it('enrichDay normalizes an invented meal cuisine', async () => {
      const { service } = makeService();
      const day = {
        date: '2026-12-14',
        meals: [
          {
            typeId: 1,
            mealId: null,
            suggestion: {
              name: 'Ceviche',
              ingredients: [],
              cuisine: 'Peruvian',
            },
          },
          {
            typeId: 1,
            mealId: null,
            suggestion: { name: 'Pad Thai', ingredients: [], cuisine: ' Thai' },
          },
          {
            typeId: 1,
            mealId: null,
            suggestion: { name: 'Mystery', ingredients: [] },
          },
        ],
      };

      const res = await (
        service as unknown as {
          enrichDay: (
            d: typeof day,
            p: Map<number, unknown[]>,
          ) => Promise<{
            meals: { suggestion?: { cuisine: string | null } }[];
          }>;
        }
      ).enrichDay(day, new Map());

      expect(res.meals.map((m) => m.suggestion?.cuisine)).toEqual([
        'other',
        'thai',
        null,
      ]);
    });

    it('regenerateMeal returns the normalized cuisine of a new meal', async () => {
      const { service } = makeService();
      create.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: '"mealId":null,"name":"Pad Thai","ingredients":["rice noodles"],"cuisine":"Thai","reason":"x"}',
          },
        ],
      });

      const res = await service.regenerateMeal(1, 1, '2026-01-01', '');

      expect(res.mealId).toBeNull();
      expect(res.suggestion).toEqual({
        name: 'Pad Thai',
        ingredients: ['rice noodles'],
        cuisine: 'thai',
      });
    });
  });
});
