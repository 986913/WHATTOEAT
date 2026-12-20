import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import * as dayjs from 'dayjs';
import { registerDecorator, ValidationOptions } from 'class-validator';

/** A real YYYY-MM-DD date that falls on a Monday. */
export function isWeekStart(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const d = dayjs(value);
  return d.isValid() && d.format('YYYY-MM-DD') === value && d.day() === 1;
}

export function IsWeekStart(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isWeekStart',
      target: target.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be a Monday in YYYY-MM-DD format`,
        ...options,
      },
      validator: { validate: isWeekStart },
    });
}

@Injectable()
export class WeekStartPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isWeekStart(value)) {
      throw new BadRequestException(
        'weekStart must be a Monday in YYYY-MM-DD format',
      );
    }
    return value;
  }
}
