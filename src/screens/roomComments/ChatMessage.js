import { View, Text, StyleSheet, Pressable } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { DS } from '../../styles/global';
import placeholderText from '../../utils/placeholderText';
import { clockTime, isPlaceholder, quoteOf } from './readable';

const AVATAR = 32;
const GAP = DS.space.listGap;

// The time, or why there isn't one yet (specs/room-comments R2.9).
const stampText = (comment) => {
  if (comment.failed) {
    return 'Couldn\'t send';
  }
  return comment.pending ? 'Sending…' : clockTime(comment.createdAt);
};

const Stamp = ({ comment }) => (
  <Text style={[styles.stamp, comment.failed && styles.failed]}>{stampText(comment)}</Text>
);

const Unread = ({ comment }) => (comment.read ? null : <View style={styles.unreadDot} />);

// The whole message is one element to VoiceOver, so anything left out of its
// label is never spoken (R2.11).
const spokenLabel = (comment, parent, quote) => {
  const parts = [comment.username, `page ${comment.page + 1}`];
  if (parent) {
    parts.push(isPlaceholder(parent) ? `replying to: ${placeholderText(parent)}` : `replying to ${parent.username}`);
  } else if (quote) {
    parts.push(quote);
  }
  parts.push(stampText(comment));
  if (!comment.read) {
    parts.push('unread');
  }
  return `${parts.join(', ')}: ${comment.body}`;
};

// One message in the Newest stream (board C): no bubble and nothing to type
// in; the whole message is the tap that opens its thread. `grouped` follows
// one by the same person, so its time moves to the line saying where it is.
const ChatMessage = ({ comment, parent, thread, grouped, onPress }) => {
  const page = comment.page + 1;
  const quote = quoteOf(thread);
  const aside = grouped ? (
    <View style={styles.aside}>
      <Stamp comment={comment} />
      <Unread comment={comment} />
    </View>
  ) : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.message, pressed && styles.messagePressed]}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(comment, parent, quote)}
      accessibilityHint="Opens its thread"
    >
      {({ pressed }) => (
        <>
          {grouped ? <View style={styles.indent} /> : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{comment.initials}</Text>
            </View>
          )}
          <View style={styles.content}>
            {grouped ? null : (
              <View style={styles.line}>
                <Text style={styles.name} numberOfLines={1}>{comment.username}</Text>
                <Stamp comment={comment} />
                <Unread comment={comment} />
              </View>
            )}
            <View style={styles.line}>
              {parent ? (
                <View style={styles.reply}>
                  <Icon name="arrow-undo-outline" size={13} color={DS.colors.placeholder} />
                  {isPlaceholder(parent) ? null : (
                    <Text style={styles.replyName} numberOfLines={1}>{parent.username}</Text>
                  )}
                  <Text style={styles.replyText} numberOfLines={1}>
                    {isPlaceholder(parent) ? placeholderText(parent) : parent.body}
                  </Text>
                  <Text style={styles.stamp}>· p. {page}</Text>
                </View>
              ) : (
                <View style={[styles.tag, pressed && styles.tagPressed]}>
                  <Text style={styles.tagText} numberOfLines={1}>
                    {quote ? `p. ${page} · ${quote}` : `Page ${page}`}
                  </Text>
                </View>
              )}
              {aside}
            </View>
            <Text style={styles.body} numberOfLines={3}>{comment.body}</Text>
          </View>
        </>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  // The highlight reaches into the gutter so the text stays on it (R7.1).
  message: {
    flexDirection: 'row',
    gap: GAP,
    marginHorizontal: -DS.spacing[8],
    padding: DS.spacing[8],
    borderRadius: DS.radius.banner,
  },
  messagePressed: {
    backgroundColor: DS.colors.surfaceContainer,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: DS.radius.full,
    backgroundColor: DS.colors.surfaceContainerHighest,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    ...DS.type.meta,
    fontFamily: DS.font.extraBold,
    color: DS.colors.onSurface,
  },
  indent: {
    width: AVATAR,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: DS.spacing[4],
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DS.spacing[8],
  },
  name: {
    ...DS.type.tileTitle,
    flexShrink: 1,
    color: DS.colors.onSurface,
  },
  stamp: {
    ...DS.type.meta,
    color: DS.colors.placeholder,
  },
  failed: {
    color: DS.colors.error,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: DS.radius.full,
    backgroundColor: DS.colors.primary,
  },
  aside: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DS.spacing[8],
  },
  tag: {
    flexShrink: 1,
    paddingHorizontal: GAP,
    paddingVertical: DS.spacing[4],
    borderRadius: DS.radius.sm,
    backgroundColor: DS.colors.surfaceContainer,
  },
  tagPressed: {
    backgroundColor: DS.colors.surfaceContainerHigh,
  },
  tagText: {
    ...DS.type.meta,
    color: DS.colors.onSurfaceVariant,
  },
  reply: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: DS.spacing[4],
  },
  replyName: {
    ...DS.type.meta,
    fontFamily: DS.font.extraBold,
    maxWidth: '40%',
    color: DS.colors.onSurfaceVariant,
  },
  replyText: {
    ...DS.type.meta,
    flexShrink: 1,
    color: DS.colors.placeholder,
  },
  body: {
    ...DS.type.body,
    color: DS.colors.body,
  },
});

export default ChatMessage;
