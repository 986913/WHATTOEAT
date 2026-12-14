import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Feedback from './index';
import axios from '../../utils/axios';

jest.mock('axios', () => ({
  __esModule: true,
  default: { isAxiosError: () => false },
  isAxiosError: () => false,
}));
jest.mock('../../utils/axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));
jest.mock('../../components/AppToast', () => ({
  __esModule: true,
  default: ({ show, message }: { show: boolean; message: string }) =>
    show ? <div role='alert'>{message}</div> : null,
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

beforeEach(() => jest.resetAllMocks());

test('feedback has one box and Send', () => {
  const { container } = render(<Feedback />);
  expect(
    screen.getByRole('heading', { level: 1, name: 'Feedback' }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  expect(container.querySelector('.card')).toBeNull();
});

test('sending shows a toast', async () => {
  mockedAxios.post.mockResolvedValue({ data: {} });
  render(<Feedback />);
  await userEvent.type(screen.getByRole('textbox'), '  more dice  ');
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() =>
    expect(mockedAxios.post).toHaveBeenCalledWith('/feedback', {
      message: 'more dice',
    }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Thank you for your feedback!',
  );
  expect(screen.getByRole('textbox')).toHaveValue('');
});
