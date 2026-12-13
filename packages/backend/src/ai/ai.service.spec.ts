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
): Promise<void> {
  return (
    service as {
      runGeneration: (
        t: string,
        u: number,
        p: string | undefined,
      ) => Promise<void>;
    }
  ).runGeneration(taskId, userId, prompt);
}

function makeService() {
  const planService = {
    getEligibleMealsByType: jest
      .fn()
      .mockImplementation((typeId: number) =>
        Promise.resolve(
          typeId === 1
            ? [{ id: 7, name: 'Oats', creator: null, ingredients: [] }]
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

  it('omits the constraints block when describeForPrompt returns null', async () => {
    const { service, preferenceService } = makeService();
    preferenceService.describeForPrompt.mockResolvedValue(null);
    stream.mockReturnValue((async function* () {})());

    await runGeneration(service, 't2', 1, 'spicy');

    expect(stream.mock.calls[0][0].system).not.toContain('HARD CONSTRAINTS');
  });
});
