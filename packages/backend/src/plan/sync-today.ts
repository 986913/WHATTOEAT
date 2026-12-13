import * as dayjs from 'dayjs';

/** Furthest a client's local date may be from the server date, in days. */
const MAX_SKEW_DAYS = 1;

/**
 * The "today" used as the saved-plan sync cutoff (`date >= today`).
 *
 * The browser sends its local date so the cutoff matches the Today page. It is
 * trusted only when it is a real YYYY-MM-DD date within ±1 day of the server's
 * date (every real time zone is); otherwise the server date is used.
 */
export const resolveSyncToday = (
  clientToday?: string,
  now: dayjs.Dayjs = dayjs(),
): string => {
  const serverToday = now.format('YYYY-MM-DD');
  if (!clientToday || !/^\d{4}-\d{2}-\d{2}$/.test(clientToday)) {
    return serverToday;
  }
  const client = dayjs(clientToday);
  // Rejects roll-overs such as 2026-02-31
  if (!client.isValid() || client.format('YYYY-MM-DD') !== clientToday) {
    return serverToday;
  }
  // Rounded so a DST shift (23h/25h day) still counts as whole days
  const skew = Math.round(client.diff(dayjs(serverToday), 'day', true));
  return Math.abs(skew) <= MAX_SKEW_DAYS ? clientToday : serverToday;
};
