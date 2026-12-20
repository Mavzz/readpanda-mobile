export const isPlaceholder = (c) => !!(c.deleted || c.hidden);

// Everything in a thread someone can read, oldest first. A reply carries the
// comment it answers as `parent`, which may itself be a placeholder.
export const readableIn = (thread) =>
  thread.comments
    .flatMap((root) => [
      { comment: root, parent: null },
      ...(root.replies || []).map((reply) => ({ comment: reply, parent: root })),
    ])
    .filter(({ comment }) => !isPlaceholder(comment))
    .sort((a, b) => a.comment.createdAt - b.comment.createdAt);

// The passage in quotes. PDF text keeps its line breaks, which would cut a
// one-line tag short. Empty for a page-level thread.
export const quoteOf = (thread) => {
  const text = (thread.anchorText || '').replace(/\s+/g, ' ').trim();
  return text ? `“${text}”` : '';
};

// iOS puts a narrow no-break space before AM/PM, which Manrope draws as almost
// nothing.
export const clockTime = (timestamp) =>
  new Date(timestamp).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ');

const dayStart = (timestamp) => new Date(timestamp).setHours(0, 0, 0, 0);

export const isSameDay = (a, b) => dayStart(a) === dayStart(b);

export const dayLabel = (timestamp, now) => {
  if (isSameDay(timestamp, now)) {
    return 'Today';
  }
  // By date rather than 24 hours back, which a clock change would put off.
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(timestamp, yesterday)) {
    return 'Yesterday';
  }
  const date = new Date(timestamp);
  const year = date.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year });
};
