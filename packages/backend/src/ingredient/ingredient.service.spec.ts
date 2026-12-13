import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IngredientService } from './ingredient.service';
import { IngredientEntity } from './entities/ingredient.entity';
import { SlackService } from 'src/slack/slack.service';
import { FoodTag } from 'src/preference/preference.constants';

describe('IngredientService', () => {
  let service: IngredientService;
  let repo: Record<string, jest.Mock> & {
    save: jest.Mock<Promise<unknown>, [{ tagLinks: unknown }]>;
  };
  let qb: { where: jest.Mock; leftJoinAndSelect: jest.Mock; getOne: jest.Mock };
  let slack: { notify: jest.Mock };

  const links = (id: number, tags: FoodTag[]) =>
    tags.map((tag) => ({ ingredientId: id, tag }));

  beforeEach(async () => {
    qb = {
      where: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    repo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((x: unknown) => x),
      save: jest.fn((x: { tagLinks: unknown }) =>
        Promise.resolve({ id: 10, ...x }),
      ),
      delete: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    };
    slack = { notify: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IngredientService,
        { provide: getRepositoryToken(IngredientEntity), useValue: repo },
        { provide: SlackService, useValue: slack },
      ],
    }).compile();
    service = module.get(IngredientService);
  });

  it('admin create stores tags and sets reviewedAt', async () => {
    const res = await service.create(
      { name: 'Bacon', tags: [FoodTag.PORK] },
      { userId: 1, username: 'root', isAdmin: true },
    );
    expect(res.tags).toEqual(['pork']);
    expect(res.reviewedAt).toBeInstanceOf(Date);
    expect(slack.notify).not.toHaveBeenCalled();
  });

  it('non-admin create ignores tags, leaves reviewedAt null, notifies Slack', async () => {
    const res = await service.create(
      { name: 'Bacon', tags: [FoodTag.PORK] },
      { userId: 2, username: 'alice', isAdmin: false },
    );
    expect(res.tags).toEqual([]);
    expect(res.reviewedAt).toBeNull();
    expect(slack.notify).toHaveBeenCalledWith(
      'New ingredient needs review: "Bacon" (by alice)',
    );
  });

  it('create returns the existing row on case-insensitive match and does not notify', async () => {
    qb.getOne.mockResolvedValue({
      id: 5,
      name: 'Chicken',
      reviewedAt: null,
      tagLinks: [],
    });
    const res = await service.create(
      { name: 'chicken' },
      { userId: 2, username: 'alice', isAdmin: false },
    );
    expect(res.id).toBe(5);
    expect(repo.save).not.toHaveBeenCalled();
    expect(slack.notify).not.toHaveBeenCalled();
  });

  it('update replaces tags and marks reviewed', async () => {
    repo.findOne.mockResolvedValue({
      id: 3,
      name: 'Peanuts',
      reviewedAt: null,
      tagLinks: links(3, [FoodTag.NUTS]),
    });
    const res = await service.update(3, {
      name: 'Peanut',
      tags: [FoodTag.NUTS, FoodTag.GLUTEN],
    });
    expect(res.name).toBe('Peanut');
    expect(res.tags).toEqual(['nuts', 'gluten']);
    expect(res.reviewedAt).toBeInstanceOf(Date);
    const saved = repo.save.mock.calls[0][0];
    expect(saved.tagLinks).toEqual([
      { ingredientId: 3, tag: 'nuts' },
      { ingredientId: 3, tag: 'gluten' },
    ]);
  });

  it('findAll maps tagLinks to tags', async () => {
    repo.find.mockResolvedValue([
      {
        id: 1,
        name: 'Bacon',
        reviewedAt: null,
        tagLinks: links(1, [FoodTag.PORK]),
      },
    ]);
    const res = await service.findAll();
    expect(repo.find).toHaveBeenCalledWith({ relations: { tagLinks: true } });
    expect(res).toEqual([
      { id: 1, name: 'Bacon', tags: ['pork'], reviewedAt: null },
    ]);
  });
});
