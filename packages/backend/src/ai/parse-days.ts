import { BadRequestException } from '@nestjs/common';

/** `days` from a request body: an integer 1–14, default 7. */
export const parseDays = (value: unknown): number => {
  if (value === undefined || value === null) return 7;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 14) {
    throw new BadRequestException('days must be 1-14');
  }
  return n;
};
