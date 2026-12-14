import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ClassConstructor } from 'class-transformer';
import { CreateMealDTO } from './create-meal.dto';
import { UpdateMealDTO } from './update-meal.dto';

const base = { name: 'Mapo tofu', types: ['dinner'], ingredientIds: [1] };

const propsWithErrors = async (cls: ClassConstructor<object>, plain: object) =>
  (await validate(plainToInstance(cls, plain))).map((e) => e.property);

describe.each([
  ['CreateMealDTO', CreateMealDTO],
  ['UpdateMealDTO', UpdateMealDTO],
])('%s photo and video links', (_name, cls) => {
  it('accepts empty links (a dish without a photo or video)', async () => {
    expect(
      await propsWithErrors(cls, { ...base, imageUrl: '', videoUrl: '' }),
    ).toEqual([]);
  });

  it('accepts missing links', async () => {
    expect(await propsWithErrors(cls, base)).toEqual([]);
  });

  it('accepts real links', async () => {
    expect(
      await propsWithErrors(cls, {
        ...base,
        imageUrl: 'https://img.example.com/a.jpg',
        videoUrl: 'https://youtu.be/abc',
      }),
    ).toEqual([]);
  });

  it('still rejects a link that is not a URL', async () => {
    const props = await propsWithErrors(cls, {
      ...base,
      imageUrl: 'not a url',
      videoUrl: 'nope',
    });
    expect(props).toEqual(expect.arrayContaining(['imageUrl', 'videoUrl']));
  });
});
