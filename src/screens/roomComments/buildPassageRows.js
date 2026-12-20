import { readableIn } from './readable';

// By page as flat rows (specs/room-comments R9): a 'passage' per thread with
// something readable, and 'locked' last. The store already keeps threads by
// page, then oldest first (R3.2).
const buildPassageRows = (threads, lockedCount) => {
  const rows = [];
  (threads || []).forEach((thread) => {
    const readable = readableIn(thread).map((m) => m.comment);
    if (readable.length === 0) {
      return;
    }
    const between = readable.slice(1, -1);
    rows.push({
      type: 'passage',
      key: thread.anchorKey,
      thread,
      first: readable[0],
      latest: readable.length > 1 ? readable[readable.length - 1] : null,
      between: between.length,
      betweenUnread: between.filter((c) => !c.read).length,
    });
  });
  if (lockedCount > 0) {
    rows.push({ type: 'locked', key: 'locked', count: lockedCount });
  }
  return rows;
};

export default buildPassageRows;
