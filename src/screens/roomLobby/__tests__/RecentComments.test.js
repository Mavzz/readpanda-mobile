// The lobby's Recent card and its See all (specs/room-comments R1.1, R1.4).
import { render, screen, fireEvent } from '@testing-library/react-native';

jest.mock('../../../components/RoomThreadSheet', () => ({ __esModule: true, default: () => null }));
let mockState;
jest.mock('../../../stores/commentsStore', () => ({ __esModule: true, default: (pick) => pick(mockState) }));

import RecentComments from '../RecentComments';

const book = { id: 'bk_1', roomId: 'rm_1', roomName: 'Night owls' };
const thread = {
  anchorKey: 'a',
  page: 4,
  unreadCount: 0,
  comments: [{ id: 'a1', username: 'ada', initials: 'AD', page: 4, body: 'hi', createdAt: 100, replies: [] }],
};

beforeEach(() => {
  mockState = { byBook: { bk_1: { threads: [thread], lockedCount: 2 } }, markThreadRead: jest.fn() };
});

it('links to the whole list when it shows a comment (R1.1)', async () => {
  const onSeeAll = jest.fn();
  await render(<RecentComments book={book} onSeeAll={onSeeAll} />);
  await fireEvent.press(screen.getByText('See all'));
  expect(onSeeAll).toHaveBeenCalled();
});

it('has no See all with only the lock row (R1.4)', async () => {
  mockState.byBook.bk_1.threads = [];
  await render(<RecentComments book={book} onSeeAll={jest.fn()} />);
  expect(screen.getByText('2 more unlock as you read')).toBeTruthy();
  expect(screen.queryByText('See all')).toBeNull();
});
