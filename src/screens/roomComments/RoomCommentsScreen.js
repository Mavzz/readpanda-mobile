import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
  RefreshControl,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { DS } from '../../styles/global';
import SeeAllHeader from '../../components/SeeAllHeader';
import RoomThreadSheet from '../../components/RoomThreadSheet';
import ReadableColumn from '../../components/ReadableColumn';
import { showToast } from '../../components/Toaster';
import useCommentsStore from '../../stores/commentsStore';
import useRoomStore from '../../stores/roomStore';
import useLayout from '../../hooks/useLayout';
import { useScreenTracking } from '../../utils/screenTracking';
import useActiveRoomBook from '../roomLobby/useActiveRoomBook';
import buildChatRows from './buildChatRows';
import buildPassageRows from './buildPassageRows';
import ChatMessage from './ChatMessage';
import PassageCard from './PassageCard';

// Room › Recent › See all, and Home › New in your rooms › See all
// (specs/room-comments): everything the reader has unlocked in the room's
// current book, and the rest as a count. Newest is a chat stream to catch up
// on; By page gathers the talk by passage.
const SORTS = [
  { value: 'newest', label: 'Newest', icon: 'time-outline' },
  { value: 'page', label: 'By page', icon: 'book-outline' },
];

// Space between cards, not a line (the no-line rule).
const CardGap = () => <View style={styles.cardGap} />;

const Message = ({ icon, title, line, action, onAction }) => (
  <View style={styles.message}>
    <Icon name={icon} size={30} color={DS.colors.onSurfaceVariant} />
    <Text style={styles.messageTitle}>{title}</Text>
    {line ? <Text style={styles.messageText}>{line}</Text> : null}
    {action ? (
      <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
        <Text style={styles.link}>{action}</Text>
      </Pressable>
    ) : null}
  </View>
);

const RoomCommentsScreen = ({ route }) => {
  const navigation = useNavigation();
  const room = route?.params?.room ?? null;
  // Loads the comments on open and again on reconnect (R6.1, R6.6).
  const book = useActiveRoomBook(room);
  const entry = useCommentsStore((s) => (book ? s.byBook[book.id] : undefined));
  const loadComments = useCommentsStore((s) => s.loadComments);
  const markThreadRead = useCommentsStore((s) => s.markThreadRead);
  const { isLarge, pagePad } = useLayout();
  // Not remembered: every visit starts on Newest (R3.4).
  const [sort, setSort] = useState('newest');
  const [openKey, setOpenKey] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  // loadComments doesn't say whether it worked. A fetch that has run and
  // left loadedAt at 0 failed; this keeps that from reading as a failure
  // before the first fetch has even started.
  const [attempted, setAttempted] = useState(false);

  useScreenTracking();

  useEffect(() => {
    if (entry?.loading) {
      setAttempted(true);
    }
  }, [entry?.loading]);

  // An admin deleted the room while it was open (R8.1). Wait until this page
  // is on top, as the lobby does.
  const removed = useRoomStore((s) => !!room?.id && s.removedRoomIds.includes(room.id));
  const isFocused = useIsFocused();
  useEffect(() => {
    if (removed && isFocused) {
      showToast('This room was removed', 'info');
      navigation.goBack();
    }
  }, [removed, isFocused, navigation]);

  const isChat = sort === 'newest';
  const rows = useMemo(
    () => (isChat
      ? buildChatRows(entry?.threads, entry?.lockedCount || 0)
      : buildPassageRows(entry?.threads, entry?.lockedCount || 0)),
    [entry?.threads, entry?.lockedCount, isChat],
  );
  // Looked up each render, so the sheet follows replies and likes, and
  // closes when the thread is deleted (R5.3).
  const openThread = (entry?.threads || []).find((t) => t.anchorKey === openKey) || null;

  const hasData = !!entry?.loadedAt || (entry?.threads?.length || 0) > 0;
  const failed = attempted && !entry?.loading && !hasData;
  const hasThreads = rows.some((r) => r.type === 'message' || r.type === 'passage');
  // The stream is inverted, so it opens at its newest message and a short one
  // sits at the bottom. The messages for an empty one read from the top.
  const inverted = isChat && hasThreads;
  const data = useMemo(() => (inverted ? [...rows].reverse() : rows), [rows, inverted]);

  const reload = () => (book ? loadComments(room.id, book.id) : Promise.resolve());

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const openRow = (thread) => {
    setOpenKey(thread.anchorKey);
    markThreadRead(book.id, thread.anchorKey);
  };

  const renderRow = ({ item }) => {
    let row;
    if (item.type === 'day') {
      row = <Text style={styles.day}>{item.label}</Text>;
    } else if (item.type === 'new') {
      row = (
        <View style={styles.newPill}>
          <Text style={styles.newText}>{item.count} new</Text>
        </View>
      );
    } else if (item.type === 'locked') {
      row = (
        <View style={styles.locked}>
          <Icon name="lock-closed-outline" size={13} color={DS.colors.onSurfaceVariant} />
          <Text style={styles.lockedText}>
            {item.count} more unlock{item.count === 1 ? 's' : ''} as you read
          </Text>
        </View>
      );
    } else if (item.type === 'message') {
      row = (
        <ChatMessage
          comment={item.comment}
          parent={item.parent}
          thread={item.thread}
          grouped={item.grouped}
          onPress={() => openRow(item.thread)}
        />
      );
    } else {
      row = (
        <PassageCard
          thread={item.thread}
          first={item.first}
          latest={item.latest}
          between={item.between}
          betweenUnread={item.betweenUnread}
          onPress={() => openRow(item.thread)}
        />
      );
    }
    return isLarge ? <ReadableColumn>{row}</ReadableColumn> : row;
  };

  let empty = null;
  if (!book) {
    // Neither entry point links here without a book; a stale route might.
    empty = <Message icon="book-outline" title="This room hasn't picked a book yet" />;
  } else if (failed) {
    empty = (
      <Message
        icon="cloud-offline-outline"
        title="Couldn't load comments."
        action="Try again"
        onAction={reload}
      />
    );
  } else if (!hasData) {
    empty = <ActivityIndicator style={styles.spinner} color={DS.colors.primary} />;
  } else if (!hasThreads) {
    empty = (
      <Message
        icon="chatbubbles-outline"
        title={entry?.lockedCount ? 'Nothing unlocked yet' : 'No comments yet'}
        line={entry?.lockedCount ? null : 'Long-press a passage in the reader to start one.'}
      />
    );
  }

  const subtitle = [book?.title, room?.name].filter(Boolean).join(' · ');

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={DS.colors.background} />
      <SeeAllHeader
        title="Comments"
        subtitle={subtitle}
        sort={{ options: SORTS, value: sort, onChange: setSort }}
      />
      <FlatList
        // A fresh list per sort, so each starts from its beginning (R3.3);
        // inverted can't change on a mounted one.
        key={`${sort}-${inverted}`}
        testID="room-comments-list"
        inverted={inverted}
        data={data}
        style={inverted && styles.stream}
        keyExtractor={(item) => item.key}
        renderItem={renderRow}
        // The empty message sits above a lone lock row too, so it can't be
        // ListEmptyComponent.
        ListHeaderComponent={<View style={styles.headerGap}>{empty}</View>}
        ItemSeparatorComponent={isChat ? null : CardGap}
        contentContainerStyle={[styles.content, { paddingHorizontal: pagePad }]}
        showsVerticalScrollIndicator={false}
        refreshControl={book ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[DS.colors.primary]}
            tintColor={DS.colors.primary}
          />
        ) : undefined}
      />

      {inverted ? (
        // Where a chat has its message box (R2.10).
        <SafeAreaView edges={['bottom']}>
          <ReadableColumn style={[styles.hint, { paddingHorizontal: pagePad }]}>
            <Text style={styles.hintText}>
              Tap a comment to open its thread. To start one, long-press a passage in the reader.
            </Text>
          </ReadableColumn>
        </SafeAreaView>
      ) : null}

      {book ? (
        <RoomThreadSheet
          thread={openThread}
          bookId={book.id}
          roomId={book.roomId}
          roomName={book.roomName}
          onClose={() => setOpenKey(null)}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DS.colors.background,
  },
  content: {
    paddingBottom: DS.spacing[32],
  },
  // Keeps messages scrolling under the header clear of its subtitle.
  stream: {
    marginTop: DS.space.headerToContent,
  },
  cardGap: {
    height: DS.spacing[12],
  },
  headerGap: {
    paddingBottom: DS.space.headerToContent,
  },
  day: {
    ...DS.type.eyebrow,
    alignSelf: 'center',
    paddingTop: DS.spacing[12],
    paddingBottom: DS.spacing[4],
    color: DS.colors.placeholder,
  },
  newPill: {
    alignSelf: 'center',
    marginVertical: DS.spacing[4],
    paddingHorizontal: DS.spacing[12],
    paddingVertical: DS.spacing[4],
    borderRadius: DS.radius.pill,
    backgroundColor: DS.colors.primary,
  },
  newText: {
    ...DS.type.meta,
    fontFamily: DS.font.extraBold,
    color: DS.colors.onPrimary,
  },
  locked: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: DS.spacing[8],
    marginTop: DS.spacing[8],
    paddingHorizontal: DS.spacing[16],
    paddingVertical: DS.spacing[8],
    borderRadius: DS.radius.pill,
    backgroundColor: DS.colors.surfaceContainerLow,
  },
  hint: {
    paddingTop: DS.spacing[12],
    paddingBottom: DS.spacing[12],
  },
  hintText: {
    ...DS.type.meta,
    textAlign: 'center',
    color: DS.colors.placeholder,
  },
  lockedText: {
    ...DS.type.meta,
    color: DS.colors.onSurfaceVariant,
  },
  spinner: {
    paddingVertical: DS.spacing[24],
  },
  message: {
    alignItems: 'center',
    gap: DS.space.listGap,
    paddingVertical: DS.spacing[48],
  },
  messageTitle: {
    ...DS.type.rowTitle,
    color: DS.colors.onSurface,
    textAlign: 'center',
  },
  messageText: {
    ...DS.type.body,
    color: DS.colors.onSurfaceVariant,
    textAlign: 'center',
  },
  link: {
    ...DS.type.meta,
    color: DS.colors.primary,
  },
});

export default RoomCommentsScreen;
