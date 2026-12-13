import dayjs from 'dayjs';

/** The browser's local date (YYYY-MM-DD) — the app's notion of "today". */
export const localToday = (): string => dayjs().format('YYYY-MM-DD');
