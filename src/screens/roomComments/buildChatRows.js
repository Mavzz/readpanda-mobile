import { dayLabel, isSameDay, readableIn } from './readable';

// Where the "N new" marker goes: the oldest of the unread messages at the
// end, and how many there are. The reader's own messages are read, so they
// are stepped over rather than ending the run (specs/room-comments R2.8).
const unreadRun = (messages) => {
  let start = -1;
  let count = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const { comment } = messages[i];
    if (!comment.isMine) {
      if (comment.read) {
        break;
      }
      start = i;
      count += 1;
    }
  }
  return { start, count };
};

// Newest as flat rows, oldest first (R2): a 'message' per readable comment
// and reply, 'day' where the day changes, one 'new' marker, and 'locked'
// last. Pure, so the order can be tested without rendering.
const buildChatRows = (threads, lockedCount, now = Date.now()) => {
  const messages = (threads || [])
    .flatMap((thread) => readableIn(thread).map((m) => ({ ...m, thread })))
    .sort((a, b) => a.comment.createdAt - b.comment.createdAt);
  const unread = unreadRun(messages);

  const rows = [];
  messages.forEach((message, i) => {
    const { comment } = message;
    const previous = messages[i - 1]?.comment;
    const newDay = !previous || !isSameDay(previous.createdAt, comment.createdAt);
    const marked = i === unread.start;
    if (newDay) {
      rows.push({ type: 'day', key: `day-${comment.id}`, label: dayLabel(comment.createdAt, now) });
    }
    if (marked) {
      rows.push({ type: 'new', key: 'new', count: unread.count });
    }
    rows.push({
      type: 'message',
      key: comment.id,
      ...message,
      // By name: a comment still being sent has no user id yet.
      grouped: !newDay && !marked && previous.username === comment.username,
    });
  });
  if (lockedCount > 0) {
    rows.push({ type: 'locked', key: 'locked', count: lockedCount });
  }
  return rows;
};

export default buildChatRows;
