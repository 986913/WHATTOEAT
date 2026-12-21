import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetMealsDTO } from './get-meals.dto';

const errorsFor = (plain: object) =>
  validate(plainToInstance(GetMealsDTO, plain));

describe('GetMealsDTO.keyword', () => {
  it('accepts a request without keyword', async () => {
    expect(await errorsFor({ page: 1 })).toHaveLength(0);
  });

  it('accepts a normal keyword', async () => {
    expect(await errorsFor({ page: 1, keyword: 'chicken' })).toHaveLength(0);
  });

  it('rejects a keyword longer than 50 characters', async () => {
    const errors = await errorsFor({ page: 1, keyword: 'a'.repeat(51) });
    expect(errors.map((e) => e.property)).toContain('keyword');
  });

  it('checks length after trimming surrounding spaces', async () => {
    const errors = await errorsFor({
      page: 1,
      keyword: `   ${'a'.repeat(50)}   `,
    });
    expect(errors).toHaveLength(0);
  });

  it('rejects a non-string keyword', async () => {
    const errors = await errorsFor({ page: 1, keyword: 123 });
    expect(errors.map((e) => e.property)).toContain('keyword');
  });
});

describe('GetMealsDTO.mealPrep', () => {
  const mealPrepOf = (value: unknown) =>
    plainToInstance(GetMealsDTO, { page: 1, mealPrep: value }).mealPrep;

  it('accepts a request without mealPrep', async () => {
    const dto = plainToInstance(GetMealsDTO, { page: 1 });
    expect(dto.mealPrep).toBeUndefined();
    expect(await validate(dto)).toHaveLength(0);
  });

  // query strings arrive as text: "false" must not turn into true
  it.each([
    ['true', true],
    ['false', false],
    [true, true],
    [false, false],
  ])('turns %p into %p', async (value, expected) => {
    expect(mealPrepOf(value)).toBe(expected);
    expect(await errorsFor({ page: 1, mealPrep: value })).toHaveLength(0);
  });

  it.each(['yes', '1', 'abc'])('rejects %p', async (value) => {
    const errors = await errorsFor({ page: 1, mealPrep: value });
    expect(errors.map((e) => e.property)).toContain('mealPrep');
  });
});
