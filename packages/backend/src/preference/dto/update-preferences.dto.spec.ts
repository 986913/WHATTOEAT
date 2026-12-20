import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePreferencesDTO } from './update-preferences.dto';

const errors = async (body: object) =>
  validate(
    plainToInstance(UpdatePreferencesDTO, {
      dietType: 'none',
      avoidTags: [],
      ...body,
    }),
    { whitelist: true },
  );

describe('UpdatePreferencesDTO cuisines', () => {
  it('accepts love/never cuisines', async () =>
    expect(
      await errors({ cuisines: [{ cuisine: 'indian', level: 'never' }] }),
    ).toHaveLength(0));

  it('accepts french and latin_american', async () =>
    expect(
      await errors({
        cuisines: [
          { cuisine: 'french', level: 'love' },
          { cuisine: 'latin_american', level: 'never' },
        ],
      }),
    ).toHaveLength(0));

  it('accepts a body without cuisines', async () =>
    expect(await errors({})).toHaveLength(0));

  it('rejects cuisines: null (only absent means "leave unchanged")', async () =>
    expect((await errors({ cuisines: null })).map((e) => e.property)).toContain(
      'cuisines',
    ));

  it('rejects other', async () =>
    expect(
      (await errors({ cuisines: [{ cuisine: 'other', level: 'love' }] }))
        .length,
    ).toBeGreaterThan(0));

  it('rejects an unknown level', async () =>
    expect(
      (await errors({ cuisines: [{ cuisine: 'thai', level: 'okay' }] })).length,
    ).toBeGreaterThan(0));

  it('rejects an unknown cuisine', async () =>
    expect(
      (await errors({ cuisines: [{ cuisine: 'peruvian', level: 'love' }] }))
        .length,
    ).toBeGreaterThan(0));

  it('rejects the same cuisine twice', async () =>
    expect(
      (
        await errors({
          cuisines: [
            { cuisine: 'thai', level: 'love' },
            { cuisine: 'thai', level: 'never' },
          ],
        })
      ).length,
    ).toBeGreaterThan(0));

  it('keeps nested fields under whitelist (not stripped)', async () => {
    const dto = plainToInstance(UpdatePreferencesDTO, {
      dietType: 'none',
      avoidTags: [],
      cuisines: [{ cuisine: 'indian', level: 'never' }],
    });
    await validate(dto, { whitelist: true });
    expect(dto.cuisines).toEqual([{ cuisine: 'indian', level: 'never' }]);
  });
});
