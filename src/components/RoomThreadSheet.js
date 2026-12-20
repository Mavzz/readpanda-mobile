import useCommentsStore from '../stores/commentsStore';
import CommentThreadSheet from './CommentThreadSheet';

// CommentThreadSheet wired to the comments store for one room's book, for
// the screens that open a thread outside the reader (the lobby's Recent card,
// Room comments). A reply goes on the thread's own anchor. `thread` is null
// while closed; the caller looks it up from the store each render, so it
// stays live and goes null when the thread is deleted.
const RoomThreadSheet = ({ thread, bookId, roomId, roomName, onClose }) => {
  const toggleLike = useCommentsStore((s) => s.toggleLike);
  const retryComment = useCommentsStore((s) => s.retryComment);
  const addComment = useCommentsStore((s) => s.addComment);

  return (
    <CommentThreadSheet
      visible={!!thread}
      thread={thread}
      bookId={bookId}
      roomId={roomId}
      roomName={roomName}
      submitting={false}
      onSubmit={({ body, parentId }) =>
        addComment({
          roomId,
          bookId,
          page: thread?.page,
          anchorText: thread?.anchorText,
          anchorBounds: thread?.anchorBounds,
          parentId,
          body,
          fileHash: thread?.fileHash,
        }).catch(() => {})
      }
      onLike={(c) => toggleLike(bookId, c.id)}
      onRetry={(c) => retryComment(bookId, c.clientId)}
      onClose={onClose}
    />
  );
};

export default RoomThreadSheet;
