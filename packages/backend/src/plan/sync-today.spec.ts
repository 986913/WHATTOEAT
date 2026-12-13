import * as dayjs from 'dayjs';
import { resolveSyncToday } from './sync-today';

describe('resolveSyncToday', () => {
  // Server clock: 2026-12-13 (UTC on ECS)
  const now = dayjs('2026-12-13T02:00:00');

  it('uses the client date when it is the same day', () => {
    expect(resolveSyncToday('2026-12-13', now)).toBe('2026-12-13');
  });

  it('uses the client date one day behind (west of UTC)', () => {
    expect(resolveSyncToday('2026-12-12', now)).toBe('2026-12-12');
  });

  it('uses the client date one day ahead (east of UTC)', () => {
    expect(resolveSyncToday('2026-12-14', now)).toBe('2026-12-14');
  });

  it('falls back to the server date when the client date is out of range', () => {
    expect(resolveSyncToday('2026-12-11', now)).toBe('2026-12-13');
    expect(resolveSyncToday('2026-12-15', now)).toBe('2026-12-13');
    expect(resolveSyncToday('2020-01-01', now)).toBe('2026-12-13');
  });

  it('falls back to the server date when the client date is missing or malformed', () => {
    expect(resolveSyncToday(undefined, now)).toBe('2026-12-13');
    expect(resolveSyncToday('', now)).toBe('2026-12-13');
    expect(resolveSyncToday('2026-12-13T00:00:00Z', now)).toBe('2026-12-13');
    expect(resolveSyncToday('2026-02-31', dayjs('2026-03-02'))).toBe(
      '2026-03-02',
    );
  });

  it('defaults to the real clock', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-01T12:00:00'));
    try {
      expect(resolveSyncToday('2026-05-31')).toBe('2026-05-31');
      expect(resolveSyncToday('2026-05-29')).toBe('2026-06-01');
    } finally {
      jest.useRealTimers();
    }
  });
});
