// The By page cards (specs/room-comments R3.2, R4.1, R9.1–R9.3).
import buildPassageRows from '../buildPassageRows';

const comment = (id, createdAt, extra = {}) => ({ id, createdAt, read: true, replies: [], ...extra });
const thread = (anchorKey, page, comments) => ({ anchorKey, page, comments });

it('gives each readable thread one card, in the store\'s order (R3.2, R9.1)', () => {
  const rows = buildPassageRows([
    thread('a', 3, [comment('a1', 900)]),
    thread('q', 4, [comment('q1', 70, { hidden: 'reported' })]),
    thread('b', 10, [comment('b1', 100)]),
  ], 0);
  expect(rows.map((r) => r.key)).toEqual(['a', 'b']);
});

it('shows a lone message once (R9.2)', () => {
  const [row] = buildPassageRows([thread('a', 3, [comment('a1', 1)])], 0);
  expect(row.first.id).toBe('a1');
  expect(row.latest).toBeNull();
  expect(row.between).toBe(0);
});

it('shows the first and latest by time, and counts what is between (R9.2, R9.3)', () => {
  const [row] = buildPassageRows([thread('a', 3, [
    comment('a1', 1, { replies: [comment('a2', 5), comment('a5', 90)] }),
    comment('a3', 10, { read: false, replies: [comment('a4', 20)] }),
  ])], 0);
  expect(row.first.id).toBe('a1');
  expect(row.latest.id).toBe('a5');
  expect(row.between).toBe(3);
  expect(row.betweenUnread).toBe(1);
});

it('starts from the first reply under a placeholder (R9.2)', () => {
  const [row] = buildPassageRows([
    thread('p', 1, [comment('p1', 50, { deleted: 'author', replies: [comment('p2', 60)] })]),
  ], 0);
  expect(row.first.id).toBe('p2');
});

it('ends with the locked count, when there is one (R4.1)', () => {
  expect(buildPassageRows([thread('a', 3, [comment('a1', 1)])], 4).at(-1)).toEqual({ type: 'locked', key: 'locked', count: 4 });
  expect(buildPassageRows(undefined, 0)).toEqual([]);
});
