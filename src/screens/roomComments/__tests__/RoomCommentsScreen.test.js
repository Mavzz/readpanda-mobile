// Room comments (specs/room-comments R2, R3, R4.1, R5, R6, R8.1, R9).
import { render, screen, fireEvent, act } from '@testing-library/react-native';

jest.mock('@env', () => ({}), { virtual: true });
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});
const mockGoBack = jest.fn();
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
  useIsFocused: () => mockFocused,
}));
jest.mock('../../../components/PressableScale', () => {
  const { Pressable } = require('react-native');
  return { __esModule: true, default: (props) => <Pressable {...props} /> };
});
// The sort sheet as plain buttons, one per option.
jest.mock('../../../components/PickerSheet', () => {
  const { Pressable, Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ items, onSelect }) => items.map((item) => (
      <Pressable key={item.id} onPress={() => onSelect(item)} accessibilityLabel={`Pick ${item.title}`}>
        <Text>{item.title}</Text>
      </Pressable>
    )),
  };
});
// The thread sheet as a line naming the open thread and its size.
jest.mock('../../../components/RoomThreadSheet', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ thread }) => (thread ? <Text>{`Sheet ${thread.anchorKey} (${thread.comments.length})`}</Text> : null),
  };
});
const mockToast = jest.fn();
jest.mock('../../../components/Toaster', () => ({ showToast: (...args) => mockToast(...args) }));
jest.mock('../../../utils/screenTracking', () => ({ useScreenTracking: () => {} }));
let mockBook;
jest.mock('../../roomLobby/useActiveRoomBook', () => ({ __esModule: true, default: () => mockBook }));
let mockState;
jest.mock('../../../stores/commentsStore', () => ({ __esModule: true, default: (pick) => pick(mockState) }));
let mockRemoved;
jest.mock('../../../stores/roomStore', () => ({
  __esModule: true,
  default: (pick) => pick({ removedRoomIds: mockRemoved }),
}));

import RoomCommentsScreen from '../RoomCommentsScreen';
import { clockTime } from '../readable';
import relativeTime from '../../../utils/relativeTime';

const comment = (id, username, page, createdAt, replies = [], extra = {}) => ({
  id, username, initials: username.slice(0, 2).toUpperCase(), page, body: `${username} says hi`, createdAt, replies, read: true, ...extra,
});
const threads = () => [
  { anchorKey: 'a', page: 4, anchorText: 'Fred\nVincy', unreadCount: 0, comments: [comment('a1', 'ada', 4, 100)] },
  {
    anchorKey: 'b', page: 9, anchorText: '', unreadCount: 1, comments: [comment('b1', 'bo', 9, 50, [comment('b2', 'cy', 9, 900, [], { read: false })])],
  },
];
const entry = (extra) => ({ threads: threads(), lockedCount: 3, loading: false, loadedAt: 1, ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockRemoved = [];
  mockBook = { id: 'bk_1', title: 'Middlemarch', roomId: 'rm_1', roomName: 'Night owls' };
  mockState = {
    byBook: { bk_1: entry() },
    loadComments: jest.fn().mockResolvedValue(),
    markThreadRead: jest.fn(),
  };
});

const room = { id: 'rm_1', name: 'Night owls' };
const route = { params: { room } };
const bodies = () => screen.getAllByText(/ says hi$/).map((n) => n.props.children);

it('titles the list and names the book and room (R2.5)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Comments')).toBeTruthy();
  expect(screen.getByText('Middlemarch · Night owls')).toBeTruthy();
});

it('starts on Newest, an inverted stream ending at the newest message and the lock line (R3.1, R4.1)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  const list = screen.getByTestId('room-comments-list');
  expect(list.props.inverted).toBe(true);
  // Reversed, so the first row is the one at the bottom.
  expect(list.props.data.map((r) => r.key)).toEqual(['locked', 'b2', 'new', 'a1', 'b1', 'day-b1']);
  expect(screen.getByText('3 more unlock as you read')).toBeTruthy();
  expect(screen.getByText('1 new')).toBeTruthy();
});

it('says where a comment is, and what a reply answers (R2.3)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('p. 5 · “Fred Vincy”')).toBeTruthy();
  expect(screen.getByText('Page 10')).toBeTruthy();
  expect(screen.getByLabelText(/^cy, page 10, replying to bo, .*, unread: cy says hi$/)).toBeTruthy();
});

it('names a placeholder a reply answers (R2.4)', async () => {
  const [, b] = threads();
  const gone = { ...b, comments: [{ ...b.comments[0], username: '', body: '', deleted: 'author' }] };
  mockState.byBook = { bk_1: entry({ threads: [gone] }) };
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Comment deleted')).toBeTruthy();
  expect(bodies()).toEqual(['cy says hi']);
});

it('says when a reply is sending or failed (R2.9)', async () => {
  const mine = (extra) => comment('m', 'me', 4, 200, [], { isMine: true, ...extra });
  const [a] = threads();
  const withMine = (extra) => entry({ threads: [{ ...a, comments: [...a.comments, mine(extra)] }] });
  mockState.byBook = { bk_1: withMine({ pending: true }) };
  const view = await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Sending…')).toBeTruthy();

  mockState = { ...mockState, byBook: { bk_1: withMine({ failed: true }) } };
  await view.rerender(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Couldn\'t send')).toBeTruthy();
});

it('speaks a message\'s passage and time, or that it is sending or failed (R2.11)', async () => {
  const [a] = threads();
  const mine = (id, extra) => comment(id, 'me', 4, 200, [], { isMine: true, ...extra });
  mockState.byBook = { bk_1: entry({
    threads: [{ ...a, comments: [...a.comments, mine('m1', { pending: true }), mine('m2', { failed: true })] }],
  }) };
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByLabelText(`ada, page 5, “Fred Vincy”, ${clockTime(100)}: ada says hi`)).toBeTruthy();
  expect(screen.getByLabelText('me, page 5, “Fred Vincy”, Sending…: me says hi')).toBeTruthy();
  expect(screen.getByLabelText('me, page 5, “Fred Vincy”, Couldn\'t send: me says hi')).toBeTruthy();
});

it('speaks a card\'s times and what it leaves out (R9.5)', async () => {
  const [, b] = threads();
  mockState.byBook = { bk_1: entry({ threads: [{ ...b, comments: [...b.comments, comment('b3', 'di', 9, 400)] }] }) };
  await render(<RoomCommentsScreen route={route} />);
  await fireEvent.press(screen.getByLabelText('Pick By page'));
  const when = relativeTime(100);
  expect(screen.getByLabelText(
    `Page 10, whole page. 1 unread. bo, ${when}: bo says hi. 1 more in between. Latest, cy, ${when}: cy says hi`,
  )).toBeTruthy();
});

it('shows the hint in place of a message box, on Newest only (R2.10)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Tap a comment to open its thread.', { exact: false })).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Pick By page'));
  expect(screen.queryByText('Tap a comment to open its thread.', { exact: false })).toBeNull();
});

it('switches to By page, a card per passage in page order (R3.2, R9.1, R9.2, R9.4)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  await fireEvent.press(screen.getByLabelText('Pick By page'));
  const list = screen.getByTestId('room-comments-list');
  expect(list.props.inverted).toBeFalsy();
  expect(list.props.data.map((r) => r.key)).toEqual(['a', 'b', 'locked']);
  expect(bodies()).toEqual(['ada says hi', 'bo says hi', 'cy says hi']);
  expect(screen.getByText('“Fred Vincy”')).toBeTruthy();
  expect(screen.getByText('Whole page')).toBeTruthy();
  expect(screen.getAllByText('New')).toHaveLength(1);
});

it('counts what a card leaves out (R9.3)', async () => {
  const [, b] = threads();
  const more = comment('b3', 'di', 9, 400, [], { read: false });
  mockState.byBook = { bk_1: entry({ threads: [{ ...b, comments: [...b.comments, more] }] }) };
  await render(<RoomCommentsScreen route={route} />);
  await fireEvent.press(screen.getByLabelText('Pick By page'));
  expect(screen.getByText('1 more in between · 1 new')).toBeTruthy();
});

it('opens a thread from a message or a card, and marks it read (R5.1)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  await fireEvent.press(screen.getByLabelText(/^bo, page 10, .*: bo says hi$/));
  expect(mockState.markThreadRead).toHaveBeenCalledWith('bk_1', 'b');
  expect(screen.getByText('Sheet b (1)')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Pick By page'));
  await fireEvent.press(screen.getByLabelText(/^Page 5, “Fred Vincy”/));
  expect(mockState.markThreadRead).toHaveBeenLastCalledWith('bk_1', 'a');
});

it('keeps the sheet on the live thread, and closes it when the thread goes (R5.3)', async () => {
  const view = await render(<RoomCommentsScreen route={route} />);
  await fireEvent.press(screen.getByLabelText(/^bo, page 10, .*: bo says hi$/));

  const [a, b] = threads();
  mockState = { ...mockState, byBook: { bk_1: entry({ threads: [a, { ...b, comments: [...b.comments, comment('b3', 'di', 9, 950)] }] }) } };
  await view.rerender(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Sheet b (2)')).toBeTruthy();

  mockState = { ...mockState, byBook: { bk_1: entry({ threads: [a] }) } };
  await view.rerender(<RoomCommentsScreen route={route} />);
  expect(screen.queryByText(/^Sheet /)).toBeNull();
});

it('shows a spinner until the first load arrives (R6.2)', async () => {
  mockState.byBook = { bk_1: { threads: [], lockedCount: 0, loading: true, loadedAt: 0 } };
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.queryByText('Couldn\'t load comments.')).toBeNull();
  expect(screen.queryByText('No comments yet')).toBeNull();
});

it('says a first load failed, and tries again (R6.3)', async () => {
  mockState.byBook = { bk_1: { threads: [], lockedCount: 0, loading: true, loadedAt: 0 } };
  const view = await render(<RoomCommentsScreen route={route} />);
  mockState = { ...mockState, byBook: { bk_1: { threads: [], lockedCount: 0, loading: false, loadedAt: 0 } } };
  await view.rerender(<RoomCommentsScreen route={route} />);

  expect(screen.getByText('Couldn\'t load comments.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(mockState.loadComments).toHaveBeenCalledWith('rm_1', 'bk_1');
});

it('keeps a cached list when a refresh fails (R6.4)', async () => {
  mockState.byBook = { bk_1: entry({ loading: true }) };
  const view = await render(<RoomCommentsScreen route={route} />);
  mockState = { ...mockState, byBook: { bk_1: entry({ loading: false }) } };
  await view.rerender(<RoomCommentsScreen route={route} />);
  // Three messages, and one quoted by its reply.
  expect(bodies()).toHaveLength(4);
  expect(screen.queryByText('Couldn\'t load comments.')).toBeNull();
});

it('fetches again on pull to refresh (R6.5)', async () => {
  await render(<RoomCommentsScreen route={route} />);
  const list = screen.getByTestId('room-comments-list');
  await act(() => list.props.refreshControl.props.onRefresh());
  expect(mockState.loadComments).toHaveBeenCalledWith('rm_1', 'bk_1');
});

it('says when there are no comments, or none unlocked yet (R6.7)', async () => {
  mockState.byBook = { bk_1: entry({ threads: [], lockedCount: 0 }) };
  const view = await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('No comments yet')).toBeTruthy();
  expect(screen.getByText('Long-press a passage in the reader to start one.')).toBeTruthy();

  mockState = { ...mockState, byBook: { bk_1: entry({ threads: [], lockedCount: 2 }) } };
  await view.rerender(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('Nothing unlocked yet')).toBeTruthy();
  expect(screen.getByText('2 more unlock as you read')).toBeTruthy();
});

it('says so when the room has no book', async () => {
  mockBook = null;
  await render(<RoomCommentsScreen route={route} />);
  expect(screen.getByText('This room hasn\'t picked a book yet')).toBeTruthy();
});

it('leaves once the room is removed, when on top (R8.1)', async () => {
  mockRemoved = ['rm_1'];
  mockFocused = false;
  const view = await render(<RoomCommentsScreen route={route} />);
  expect(mockGoBack).not.toHaveBeenCalled();

  mockFocused = true;
  await view.rerender(<RoomCommentsScreen route={route} />);
  expect(mockToast).toHaveBeenCalledWith('This room was removed', 'info');
  expect(mockGoBack).toHaveBeenCalled();
});
