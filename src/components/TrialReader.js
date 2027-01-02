import React, { useCallback, useMemo, useState } from 'react';
import { requireNativeComponent, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Icon from 'react-native-vector-icons/Ionicons';
import log from '../utils/logger';
import { DS } from '../styles/global';

// Android's rough reader, in development builds only: enough to check that a
// passage picked on an iPhone lands on the same words here, and the other way
// round (specs/android-reader, task 6). The real one replaces it in task 10.
const NativePage = requireNativeComponent('RNPdfViewer');

const TrialReader = ({
  pdfUrl,
  bookTitle,
  initialPage,
  threads,
  hasRoom,
  roomName,
  submitting,
  onPageChanged,
  onLoadComplete,
  onError,
  onBack,
  onThreadOpened,
  onSubmitComment,
}) => {
  const [page, setPage] = useState(initialPage || 0);
  const [total, setTotal] = useState(0);
  const [failure, setFailure] = useState(null);
  const [passage, setPassage] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const [body, setBody] = useState('');

  // The page only needs the anchors, not the conversations.
  const anchors = useMemo(
    () => threads.map(({ anchorKey, page: on, anchorText, bounds, unreadCount, fileHash }) => ({
      anchorKey, page: on, anchorText: anchorText || '', bounds, unreadCount: unreadCount || 0, fileHash: fileHash || '',
    })),
    [threads],
  );
  const openThread = threads.find((t) => t.anchorKey === openKey);

  const turnTo = useCallback((next) => {
    setPage(next);
    setPassage(null);
    setOpenKey(null);
    onPageChanged?.(next, total);
  }, [onPageChanged, total]);

  const handleLoad = useCallback((e) => {
    const { totalPages, fileHash } = e.nativeEvent;
    setTotal(totalPages);
    onLoadComplete?.(totalPages, fileHash, []);
    onPageChanged?.(page, totalPages);
  }, [onLoadComplete, onPageChanged, page]);

  const handleError = useCallback((e) => {
    setFailure(e.nativeEvent.message);
    onError?.(e.nativeEvent.message);
  }, [onError]);

  const handlePassage = useCallback((e) => {
    const { page: on, anchorText, bounds, fileHash } = e.nativeEvent;
    log.info(`Passage picked on page ${on + 1}: ${JSON.stringify(anchorText)}`);
    setOpenKey(null);
    setPassage({ page: on, anchorText, bounds, fileHash });
  }, []);

  const handleThread = useCallback((e) => {
    setPassage(null);
    setOpenKey(e.nativeEvent.anchorKey);
    onThreadOpened?.(e.nativeEvent.anchorKey);
  }, [onThreadOpened]);

  const send = () => {
    onSubmitComment?.({ ...passage, parentId: null, body: body.trim() });
    setBody('');
    setPassage(null);
  };

  const canSend = hasRoom && !submitting && !!body.trim();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={onBack} style={styles.button} accessibilityLabel="Back">
          <Icon name="chevron-back" size={26} color={DS.colors.onSurface} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{bookTitle}</Text>
        <TouchableOpacity
          onPress={() => turnTo(page - 1)}
          disabled={page <= 0}
          style={[styles.button, page <= 0 && styles.disabled]}
          accessibilityLabel="Previous page"
        >
          <Icon name="arrow-back" size={22} color={DS.colors.onSurface} />
        </TouchableOpacity>
        <TextInput
          key={page}
          defaultValue={String(page + 1)}
          keyboardType="number-pad"
          selectTextOnFocus
          style={styles.pageNumber}
          accessibilityLabel={`Page ${page + 1} of ${total}. Type a page to go to it`}
          onSubmitEditing={(e) => {
            const wanted = Number(e.nativeEvent.text) - 1;
            if (wanted >= 0 && wanted < total) {
              turnTo(wanted);
            }
          }}
        />
        <TouchableOpacity
          onPress={() => turnTo(page + 1)}
          disabled={page >= total - 1}
          style={[styles.button, page >= total - 1 && styles.disabled]}
          accessibilityLabel="Next page"
        >
          <Icon name="arrow-forward" size={22} color={DS.colors.onSurface} />
        </TouchableOpacity>
      </View>

      <NativePage
        style={styles.page}
        url={pdfUrl || ''}
        page={page}
        threads={anchors}
        selecting={!!passage}
        onLoadComplete={handleLoad}
        onError={handleError}
        onThreadOpened={handleThread}
        onCommentPassage={handlePassage}
      />

      <View style={styles.panel}>
        {failure ? <Text style={styles.text}>Couldn&apos;t open the book: {failure}</Text> : null}
        {passage ? (
          <>
            <ScrollView style={styles.quote}>
              <Text style={styles.text}>{passage.anchorText}</Text>
            </ScrollView>
            <View style={styles.row}>
              <TextInput
                value={body}
                onChangeText={setBody}
                editable={hasRoom}
                placeholder={hasRoom ? `Comment in ${roomName}` : 'This book isn\'t in a room'}
                placeholderTextColor={DS.colors.onSurfaceVariant}
                style={styles.input}
              />
              <TouchableOpacity
                onPress={send}
                disabled={!canSend}
                style={[styles.button, !canSend && styles.disabled]}
                accessibilityLabel="Send"
              >
                <Icon name="send" size={22} color={DS.colors.primary} />
              </TouchableOpacity>
            </View>
          </>
        ) : null}
        {openThread ? (
          <ScrollView style={styles.quote}>
            <Text style={styles.meta}>{openThread.comments.length} in this thread</Text>
            {openThread.comments.map((c) => (
              <Text key={c.id || c.clientId} style={styles.text}>{c.username}: {c.body}</Text>
            ))}
          </ScrollView>
        ) : null}
        {!failure && !passage && !openThread ? (
          <Text style={styles.meta}>
            Trial reader · {anchors.filter((t) => t.page === page).length} threads on this page. Hold a word, then drag.
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DS.colors.background,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: DS.space.listGap,
  },
  button: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.3,
  },
  title: {
    ...DS.type.rowTitle,
    flex: 1,
    color: DS.colors.onSurface,
  },
  pageNumber: {
    ...DS.type.rowTitle,
    minWidth: 48,
    textAlign: 'center',
    color: DS.colors.onSurface,
    backgroundColor: DS.colors.surfaceContainerLowest,
    borderRadius: DS.radius.sm,
  },
  page: {
    flex: 1,
  },
  // Fixed, so picking a passage doesn't resize the page under it.
  panel: {
    height: 184,
    gap: DS.space.listGap,
    padding: DS.space.topBarGutter,
    backgroundColor: DS.colors.surfaceContainerLow,
  },
  quote: {
    maxHeight: 84,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    ...DS.type.body,
    flex: 1,
    paddingHorizontal: DS.space.topBarGutter,
    color: DS.colors.onSurface,
    backgroundColor: DS.colors.surfaceContainerLowest,
    borderRadius: DS.radius.md,
  },
  text: {
    ...DS.type.body,
    color: DS.colors.onSurface,
  },
  meta: {
    ...DS.type.meta,
    color: DS.colors.onSurfaceVariant,
  },
});

export default TrialReader;
