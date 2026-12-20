// The Newest stream's rows (specs/room-comments R2.1, R2.4, R2.6–R2.8, R4.1).
import buildChatRows from '../buildChatRows';

const at = (day, hour) => new Date(2026, 10, day, hour).getTime();
const now = at(24, 12);
const comment = (id, username, createdAt, extra = {}) => ({ id, username, createdAt, read: true, replies: [], ...extra });
const thread = (anchorKey, comments) => ({ anchorKey, page: 3, comments });

const rowsOf = (threads, locked = 0) => buildChatRows(threads, locked, now);
const keys = (rows) => rows.map((r) => r.key);
const messages = (rows) => rows.filter((r) => r.type === 'message');

it('gives every comment and reply its own message, oldest first, across threads (R2.1)', () => {
  const rows = messages(rowsOf([
    thread('a', [comment('a1', 'ada', at(24, 8), { replies: [comment('a2', 'bo', at(24, 11))] })]),
    thread('b', [comment('b1', 'cy', at(24, 9))]),
  ]));
  expect(keys(rows)).toEqual(['a1', 'b1', 'a2']);
  expect(rows[2].parent.id).toBe('a1');
  expect(rows[2].thread.anchorKey).toBe('a');
  expect(rows[0].parent).toBeNull();
});

it('leaves out placeholders but keeps their replies, pointing at them (R2.4)', () => {
  const rows = messages(rowsOf([
    thread('p', [comment('p1', '', at(24, 8), { deleted: 'author', replies: [comment('p2', 'bo', at(24, 9))] })]),
    thread('q', [comment('q1', '', at(24, 8), { hidden: 'reported' })]),
  ]));
  expect(keys(rows)).toEqual(['p2']);
  expect(rows[0].parent.deleted).toBe('author');
});

it('separates days as Today, Yesterday or the date, with a year when it differs (R2.6)', () => {
  const rows = rowsOf([thread('a', [
    comment('a0', 'ada', new Date(2025, 10, 17, 8).getTime()),
    comment('a1', 'ada', at(17, 8)),
    comment('a2', 'ada', at(23, 23)),
    comment('a3', 'ada', at(24, 1)),
  ])]);
  const days = rows.filter((r) => r.type === 'day').map((r) => r.label);
  expect(days[0]).toContain('2025');
  expect(days[1]).toContain('17');
  expect(days[1]).not.toContain('2026');
  expect(days.slice(2)).toEqual(['Yesterday', 'Today']);
});

it('groups the same person in a row, but not across a day, another person or the marker (R2.7)', () => {
  const rows = messages(rowsOf([thread('a', [
    comment('a1', 'ada', at(23, 22)),
    comment('a2', 'ada', at(24, 7)),
    comment('a3', 'ada', at(24, 8)),
    comment('a4', 'bo', at(24, 9)),
    comment('a5', 'bo', at(24, 10), { read: false }),
    comment('a6', 'bo', at(24, 11), { read: false }),
  ])]));
  expect(rows.map((r) => r.grouped)).toEqual([false, false, true, false, false, true]);
});

it('marks the unread run at the end, stepping over the reader\'s own (R2.8)', () => {
  const rows = rowsOf([thread('a', [
    comment('a1', 'ada', at(24, 7), { read: false }),
    comment('a2', 'ada', at(24, 8)),
    comment('a3', 'bo', at(24, 9), { read: false }),
    comment('a4', 'me', at(24, 10), { isMine: true }),
    comment('a5', 'bo', at(24, 11), { read: false }),
  ])]);
  expect(keys(rows)).toEqual(['day-a1', 'a1', 'a2', 'new', 'a3', 'a4', 'a5']);
  expect(rows.find((r) => r.type === 'new').count).toBe(2);
});

it('has no marker when the newest message is read (R2.8)', () => {
  const rows = rowsOf([thread('a', [
    comment('a1', 'ada', at(24, 7), { read: false }),
    comment('a2', 'ada', at(24, 8)),
  ])]);
  expect(rows.some((r) => r.type === 'new')).toBe(false);
});

it('ends with the locked count, when there is one (R4.1)', () => {
  expect(rowsOf([thread('a', [comment('a1', 'ada', at(24, 7))])], 4).at(-1)).toEqual({ type: 'locked', key: 'locked', count: 4 });
  expect(rowsOf([], 0)).toEqual([]);
  expect(rowsOf(undefined, 2)).toEqual([{ type: 'locked', key: 'locked', count: 2 }]);
});
