import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import UserPlans from './index';
import axios from '../../utils/axios';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
}));
let mockMobile = false;
jest.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => mockMobile }));
jest.mock('../../components/VideoPreviewModal', () => () => null);
jest.mock('../../utils/date', () => ({ localToday: () => '2026-12-13' }));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
const mockedGet = (axios as jest.Mocked<typeof axios>).get;

const NAMES = ['Oatmeal', 'Beef Noodle Soup', 'Pork Stir Fry'];
const row = (date: string, typeId: number, meal: unknown = undefined) => ({
  date,
  type: { id: typeId },
  meal:
    meal === undefined
      ? { id: typeId, name: NAMES[typeId - 1], ingredients: [] }
      : meal,
});
const days = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = new Date(from); d <= new Date(to); d.setDate(d.getDate() + 1))
    out.push(d.toISOString().slice(0, 10));
  return out;
};
/** Nov 30 – Dec 12 fully planned except Dec 9, plus one breakfast on Nov 20 */
const ROWS = [
  ...days('2026-11-30', '2026-12-12')
    .filter((d) => d !== '2026-12-09')
    .flatMap((d) => [1, 2, 3].map((t) => row(d, t))),
  row('2026-11-20', 1),
];

const serve = (oldest: string | null, rows: unknown[] = ROWS) =>
  mockedGet.mockImplementation(async (_url: string, cfg?: any) => {
    if (cfg?.params?.limit === 1)
      return { data: { data: oldest ? [row(oldest, 1)] : [], total: 1 } };
    const { from, to } = cfg.params;
    return {
      data: (rows as { date: string }[]).filter(
        (r) => r.date >= from && r.date <= to,
      ),
    };
  });

const renderPage = () =>
  render(
    <MemoryRouter>
      <UserPlans />
    </MemoryRouter>,
  );

beforeEach(() => {
  jest.resetAllMocks();
  mockMobile = false;
});

test('title and week headings', async () => {
  serve('2026-11-20');
  renderPage();
  expect(
    await screen.findByRole('heading', { level: 1, name: 'History' }),
  ).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: 'This week · Mon 7 – Sat 12' }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: /^Last week · / }),
  ).toBeInTheDocument();
});

test('no photos anywhere', async () => {
  serve('2026-11-20');
  const { container } = renderPage();
  await screen.findByRole('heading', { name: /^Last week/ });
  expect(container.querySelectorAll('img')).toHaveLength(0);
});

test('a day without plans says Nothing planned once', async () => {
  serve('2026-11-20');
  renderPage();
  await screen.findByRole('heading', { name: /^Last week/ });
  expect(screen.getAllByText('Nothing planned')).toHaveLength(1);
});

test('a week without plans collapses to one line', async () => {
  serve('2026-11-20');
  renderPage();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Show earlier weeks' }),
  );
  expect(
    await screen.findByText('Week of Nov 23 · nothing planned'),
  ).toBeInTheDocument();
});

test('a plan without a meal shows a dash', async () => {
  serve('2026-11-20', [row('2026-12-12', 2, null)]);
  renderPage();
  await screen.findByRole('heading', { name: /^This week/ });
  expect(screen.getByText('—')).toBeInTheDocument();
});

test('tapping a dish opens a read-only drawer', async () => {
  serve('2026-11-20', [row('2026-12-12', 2)]);
  renderPage();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Beef Noodle Soup' }),
  );
  const drawer = await screen.findByRole('dialog');
  expect(
    within(drawer).getByRole('heading', { name: 'Beef Noodle Soup' }),
  ).toBeInTheDocument();
  expect(within(drawer).queryByRole('button', { name: /Shuffle/ })).toBeNull();
  expect(
    within(drawer).queryByRole('button', { name: "Don't suggest again" }),
  ).toBeNull();
});

test('Show earlier weeks loads more and hides at the oldest', async () => {
  serve('2026-11-20');
  renderPage();
  fireEvent.click(
    await screen.findByRole('button', { name: 'Show earlier weeks' }),
  );
  await screen.findByText('Week of Nov 23 · nothing planned');
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Show earlier weeks' }),
    ).toBeNull(),
  );
});

test('empty history', async () => {
  serve(null, []);
  renderPage();
  expect(
    await screen.findByText(
      "Meals you've planned show up here once the day has passed.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Show earlier weeks' }),
  ).toBeNull();
});

test('phone shows day blocks', async () => {
  mockMobile = true;
  serve('2026-11-20');
  const { container } = renderPage();
  expect(
    await screen.findByRole('heading', { name: 'Saturday 12' }),
  ).toBeInTheDocument();
  expect(container.querySelector('table')).toBeNull();
});
