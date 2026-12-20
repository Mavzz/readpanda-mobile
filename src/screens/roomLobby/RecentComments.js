import { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { DS } from '../../styles/global';
import useCommentsStore from '../../stores/commentsStore';
import RoomThreadSheet from '../../components/RoomThreadSheet';
import SectionHeader from '../home/SectionHeader';
import relativeTime from '../../utils/relativeTime';
import previewComment from '../../utils/commentPreview';

// "Recent · unlocked for you" (2c / 14i): the newest comments up to the
// reader's position, and everything beyond it as a count only — the server
// never sends text for those. A tap opens the thread, and "See all" the
// whole list (specs/room-comments R1.1). `book` is from useActiveRoomBook;
// the caller loads the comments.
const RecentComments = ({ book, limit = 3, onSeeAll }) => {
  // Subscribing to byBook, not only to the actions: action identities are
  // stable, so reading them alone would leave this section frozen when the
  // comments actually arrive.
  const commentsByBook = useCommentsStore((s) => s.byBook);
  const markThreadRead = useCommentsStore((s) => s.markThreadRead);

  const [openThreadKey, setOpenThreadKey] = useState(null);

  const commentEntry = commentsByBook[book.id];
  const threads = commentEntry?.threads || [];
  const lockedCount = commentEntry?.lockedCount || 0;
  const openThread = threads.find((t) => t.anchorKey === openThreadKey) || null;
  // A thread whose first comment is a placeholder previews its first reply.
  const recent = threads
    .filter((t) => previewComment(t))
    .sort((a, b) => previewComment(b).createdAt - previewComment(a).createdAt)
    .slice(0, limit);

  if (recent.length === 0 && lockedCount === 0) {
    return null;
  }

  return (
    <View style={styles.card}>
      {/* Only with a comment to read: a lone lock row has nothing to list (R1.4). */}
      <SectionHeader
        title="Recent · unlocked for you"
        eyebrow
        link={recent.length > 0 && onSeeAll ? 'See all' : null}
        onLink={onSeeAll}
        style={styles.header}
      />

      {recent.map((thread) => {
        const root = previewComment(thread);
        return (
          <Pressable
            key={thread.anchorKey}
            onPress={() => {
              setOpenThreadKey(thread.anchorKey);
              markThreadRead(book.id, thread.anchorKey);
            }}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel={`${root.username}, page ${root.page + 1}: ${root.body}`}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{root.initials}</Text>
            </View>
            <View style={styles.rowText}>
              <View style={styles.rowMeta}>
                <Text style={styles.name} numberOfLines={1}>{root.username}</Text>
                <Text style={styles.when}>p. {root.page + 1} · {relativeTime(root.createdAt)}</Text>
                {thread.unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
              </View>
              <Text style={styles.body} numberOfLines={2}>{root.body}</Text>
            </View>
          </Pressable>
        );
      })}

      {lockedCount > 0 ? (
        <View style={styles.locked}>
          <Icon name="lock-closed-outline" size={15} color={DS.colors.onSurfaceVariant} />
          <Text style={styles.lockedText}>
            {lockedCount} more unlock{lockedCount === 1 ? 's' : ''} as you read
          </Text>
        </View>
      ) : null}

      <RoomThreadSheet
        thread={openThread}
        bookId={book.id}
        roomId={book.roomId}
        roomName={book.roomName}
        onClose={() => setOpenThreadKey(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 14,
    borderRadius: DS.radius.md,
    backgroundColor: DS.colors.surfaceContainer,
  },
  header: {
    marginBottom: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  rowPressed: {
    opacity: 0.85,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: DS.colors.surfaceContainerHighest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 10,
    fontFamily: DS.font.extraBold,
    color: DS.colors.onSurface,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    fontSize: 12.5,
    fontFamily: DS.font.extraBold,
    color: DS.colors.onSurface,
  },
  when: {
    fontSize: 10.5,
    fontFamily: DS.font.semibold,
    color: DS.colors.placeholder,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: DS.colors.primary,
  },
  body: {
    fontSize: 13,
    fontFamily: DS.font.medium,
    color: DS.colors.body,
    lineHeight: 19.5,
  },
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lockedText: {
    ...DS.type.meta,
    color: DS.colors.onSurfaceVariant,
  },
});

export default RecentComments;
