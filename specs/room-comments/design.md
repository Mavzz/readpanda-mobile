# Room comments: Design

## Approach
A new pushed screen, `RoomCommentsScreen`, on the main stack beside
`RoomLobbyScreen`. It takes `{ room }`, as the lobby does, and gets the book
through `useActiveRoomBook(room)`. That hook already loads the room's
comments on mount and again on reconnect (R6.1, R6.6), and gives back
`{ id, title, roomId, roomName }`. Its member-progress fetch is extra here,
but it's cheap and keeps one way of finding a room's book.

Everything comes from `commentsStore.byBook[bookId]`: every unlocked thread,
sorted by page, along with `lockedCount`, `loading` and `loadedAt`. Two pure
helpers turn the threads into flat `FlatList` rows, so Jest can cover the
order and grouping without rendering:

- **`buildChatRows(threads, lockedCount, now)`** (Newest): every readable
  comment and reply, oldest first, as `message` rows
  `{ comment, thread, parent, grouped }`, with `day` rows where the local
  day changes, one `new` row above the trailing unread run, then the
  `locked` row. `parent` is the root a reply answers, placeholder or not.
- **`buildPassageRows(threads, lockedCount)`** (By page): one `passage` row
  per readable thread in the store's order, with
  `{ thread, first, latest, between, betweenUnread }`, then `locked`.

Newest renders as an **inverted** `FlatList` with the rows reversed, so it
opens at the newest message without measuring or scrolling, a short stream
sits at the bottom, and pulling up past the newest message refreshes. By
page is a plain `FlatList`. The list is keyed by sort, so switching mounts a
fresh one at its own start (R3.3). The empty, loading and error messages
always use the plain list.

The unread marks use each comment's own `read` flag. A comment that unlocks
late keeps its old time, so on Newest it appears further up with a dot
rather than under "N new"; By page marks it "New" where it belongs.

`ChatMessage` and `PassageCard` are the two row components. Both are one
`Pressable` that opens the thread. The thread sheet wiring (addComment with
the thread's anchor, like, retry, close) moves out of `RecentComments` into
a `RoomThreadSheet` used by both. `NewInRooms` keeps its own wiring because
it opens threads across several books. The lobby card keeps its own row.

What a placeholder says moves from `CommentThreadSheet` to
`src/utils/placeholderText.js`, so a reply in the stream names it the same
way (R2.4).

Header: `SeeAllHeader` with `title="Comments"`, `subtitle="{book} · {room}"`,
and its existing `sort` pill with two options: Newest (`time-outline`) and
By page (`book-outline`) (R2.5, R3.2). Board C had a compact centred title;
one header for both sorts keeps it from jumping when switching. Sort state
is local `useState`, so it starts as Newest each time (R3.4). Manrope has no
italic face, so the quotes rely on quote marks rather than board italics.

## Files
| File | Change |
|------|--------|
| `src/screens/roomComments/RoomCommentsScreen.js` | new: the screen, with header, the two lists, the hint, loading, error and empty states, pull to refresh, and the removed-room exit |
| `src/screens/roomComments/ChatMessage.js` | new: one message in the stream |
| `src/screens/roomComments/PassageCard.js` | new: one passage and its first and latest message |
| `src/screens/roomComments/buildChatRows.js` | new: pure helper for Newest |
| `src/screens/roomComments/buildPassageRows.js` | new: pure helper for By page |
| `src/screens/roomComments/readable.js` | new: a thread's readable comments, and its passage text on one line |
| `src/screens/roomComments/__tests__/` | new: Jest for both helpers and the screen |
| `src/utils/placeholderText.js` | new: moved out of `CommentThreadSheet` |
| `src/components/CommentThreadSheet.js` | modified: imports `placeholderText` |
| `src/components/RoomThreadSheet.js` | new: `CommentThreadSheet` wired to `commentsStore` for one room and book |
| `src/screens/roomLobby/RecentComments.js` | modified: uses `RoomThreadSheet`, and adds the "See all" link (`onSeeAll` prop) when it has a readable row |
| `src/screens/roomLobby/RoomLobbyScreen.js` | modified: passes `onSeeAll={() => navigation.navigate('RoomComments', { room })}` in both layouts |
| `src/screens/home/HomeScreen.js` | modified: `NewInRooms` `onSeeAll` navigates to `RoomComments` with the room, not `RoomLobbyScreen` |
| `src/navigation/MainStackNavigator.js` | modified: `<Stack.Screen name="RoomComments" … />` |
| `docs/diagrams/navigation-map.mmd` | modified: RoomLobbyScreen → RoomComments, HomeMain → RoomComments |

## Data and state
- `commentsStore`: no changes. Reads `byBook[bookId].{threads, lockedCount,
  loading, loadedAt}`. Uses `loadComments`, `markThreadRead`, `toggleLike`,
  `retryComment` and `addComment`.
- `loadComments` doesn't return whether it worked. The screen treats a fetch
  as failed when it has seen `loading` go true and then false while
  `loadedAt` is still 0. A local `attempted` flag, set when `loading` is
  first true, keeps the error from showing before the first fetch starts
  (R6.3). After one success, `loadedAt > 0` and failures just leave the
  cached list in place (R6.4), which is the store's existing behaviour.
- Pull to refresh: `RefreshControl` calls `loadComments(room.id, book.id)`,
  with `refreshing` set from a local flag cleared when the promise settles
  (R6.5).
- `useRoomStore(s => s.removedRoomIds)`, `useIsFocused` and `showToast`, as
  in `RoomLobbyScreen` (R8.1).
- No new API, endpoint or persisted key.

## Navigation
- New route `RoomComments` on `MainStackNavigator`. Params: `{ room }`, the
  same room object `RoomLobbyScreen` takes. It sits above the tabs, so it
  hides the tab bar, like the lobby.
- Lobby → RoomComments (R1.2). Home "New in your rooms" → RoomComments with
  `items[0].room` (R1.3). The items are built from `room.currentBookId`
  (`useHomeSections`), so that room's current book is the newest row's book.

## Edge cases
- **Offline on open**: the cached threads show (persisted store), the fetch
  fails quietly, and `useOnReconnect` fetches again (R6.4, R6.6).
- **Never loaded and offline**: the error state with Try again (R6.3).
- **Room has no current book** (Home can't link to this, but the lobby is in
  setup mode): `useActiveRoomBook` returns null. The screen shows
  "This room hasn't picked a book yet" and the back button. This can't happen
  from either entry point, but it guards against a stale route.
- **All of a thread deleted while its sheet is open**: `tidy` removes the
  thread, `openThread` becomes null, and the sheet closes (R5.3).
- **A blocked reader's comments**: the server already leaves them out. Block
  from the ⋯ menu reloads through `useSafetyActions` as it does today.
- **The reader passes more pages** (in another session) while the list is
  open: the next refresh moves comments from locked into the list.
- **Many threads**: `FlatList` virtualises them, and the API has no paging
  to worry about.
- **Book switched while open**: `useActiveRoomBook` follows `room.currentBook`,
  so the list shows the new book after the room reloads.

## Alternatives considered
- **A row of chips for the sort**: `GenreChips` is single-select with "tap
  again to clear", which doesn't fit two fixed options, and the See-all
  views already use the header's sort pill.
- **One card per thread in both sorts** (the first build, and board A): it
  read as a list of rows, not a conversation.
- **Chat stream for both sorts**: a passage's talk gets split up by time, so
  By page needs the passage cards.
- **`scrollToEnd` on a plain list** instead of an inverted one: it needs the
  content measured first, and rows virtualise from the wrong end.
- **Raising the lobby card's `limit` instead of a screen**: it would make a
  long lobby longer, and there'd still be no page order.
