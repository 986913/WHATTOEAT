import { BadRequestException } from '@nestjs/common';
import { parseDays } from './parse-days';

describe('parseDays', () => {
  it('defaults to 7 when missing', () => {
    expect(parseDays(undefined)).toBe(7);
  });

  it('accepts integers 1-14, including numeric strings', () => {
    expect(parseDays(1)).toBe(1);
    expect(parseDays(14)).toBe(14);
    expect(parseDays('9')).toBe(9);
  });

  it.each([0, 15, 2.5, 'abc', -1])('rejects %p', (v) => {
    expect(() => parseDays(v)).toThrow(BadRequestException);
  });
});
