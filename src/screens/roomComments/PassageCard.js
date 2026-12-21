import { View, Text, StyleSheet, Pressable } from 'react-native';
import { DS } from '../../styles/global';
import relativeTime from '../../utils/relativeTime';
import { quoteOf } from './readable';

const AVATAR = 26;

const Message = ({ comment }) => (
  <View style={styles.message}>
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{comment.initials}</Text>
    </View>
    <View style={styles.content}>
      <View style={styles.line}>
        <Text style={styles.name} numberOfLines={1}>{comment.username}</Text>
        <Text style={styles.when}>{relativeTime(comment.createdAt)}</Text>
        {comment.read ? null : (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>New</Text>
          </View>
        )}
      </View>
      <Text style={styles.body} numberOfLines={3}>{comment.body}</Text>
    </View>
  </View>
);

const spokenMessage = (comment) =>
  `${comment.username}, ${relativeTime(comment.createdAt)}: ${comment.body}`;

// The whole card is one element to VoiceOver, so anything left out of its
// label is never spoken (R9.5).
const spokenLabel = ({ thread, first, latest, between }) => {
  const parts = [`Page ${thread.page + 1}, ${quoteOf(thread) || 'whole page'}`];
  if (thread.unreadCount > 0) {
    parts.push(`${thread.unreadCount} unread`);
  }
  parts.push(spokenMessage(first));
  if (between > 0) {
    parts.push(`${between} more in between`);
  }
  if (latest) {
    parts.push(`Latest, ${spokenMessage(latest)}`);
  }
  return parts.join('. ');
};

// A passage and the talk about it, first and latest (board B, specs/
// room-comments R9). The whole card opens the thread.
const PassageCard = ({ thread, first, latest, between, betweenUnread, onPress }) => {
  const quote = quoteOf(thread);
  const page = thread.page + 1;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel({ thread, first, latest, between })}
      accessibilityHint="Opens its thread"
    >
      <View style={styles.passage}>
        {quote ? (
          <Text style={styles.quote} numberOfLines={2}>{quote}</Text>
        ) : (
          <Text style={styles.wholePage}>Whole page</Text>
        )}
        <Text style={styles.page}>p. {page}</Text>
      </View>
      <View style={styles.talk}>
        <Message comment={first} />
        {between > 0 ? (
          <Text style={styles.between}>
            {between} more in between{betweenUnread > 0 ? ` · ${betweenUnread} new` : ''}
          </Text>
        ) : null}
        {latest ? <Message comment={latest} /> : null}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: DS.radius.md,
    overflow: 'hidden',
    backgroundColor: DS.colors.surfaceContainer,
  },
  cardPressed: {
    opacity: 0.85,
  },
  passage: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: DS.spacing[12],
    paddingHorizontal: DS.spacing[16],
    paddingVertical: DS.spacing[12],
    backgroundColor: DS.colors.surfaceContainerLow,
  },
  quote: {
    ...DS.type.rowTitle,
    flex: 1,
    color: DS.colors.onSurface,
  },
  wholePage: {
    ...DS.type.eyebrow,
    color: DS.colors.onSurfaceVariant,
  },
  page: {
    ...DS.type.meta,
    color: DS.colors.onSurfaceVariant,
  },
  talk: {
    gap: DS.spacing[12],
    padding: DS.spacing[16],
  },
  message: {
    flexDirection: 'row',
    gap: DS.space.listGap,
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
    ...DS.type.eyebrow,
    letterSpacing: 0,
    color: DS.colors.onSurface,
  },
  content: {
    flex: 1,
    minWidth: 0,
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
  when: {
    ...DS.type.meta,
    color: DS.colors.placeholder,
  },
  badge: {
    paddingHorizontal: DS.spacing[8],
    borderRadius: DS.radius.pill,
    backgroundColor: DS.colors.primary,
  },
  badgeText: {
    ...DS.type.eyebrow,
    color: DS.colors.onPrimary,
  },
  body: {
    ...DS.type.body,
    color: DS.colors.body,
  },
  between: {
    ...DS.type.meta,
    // In line with the text, past the avatar.
    paddingLeft: AVATAR + DS.space.listGap,
    color: DS.colors.placeholder,
  },
});

export default PassageCard;
