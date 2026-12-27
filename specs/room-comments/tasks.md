# Room comments: Tasks

Each task should be small enough to review in one diff. Tick a task when it's
done and `yarn lint:check` passes.

- [x] 1. `buildCommentRows` helper and its tests (R2.4, R3.1, R3.2, R4.1)
  - `src/screens/roomComments/buildCommentRows.js`: newest and page sorts,
    "Page N" header rows, placeholder threads previewing their first reply,
    unreadable threads dropped, lock row last
  - `__tests__/buildCommentRows.test.js`: covers each of those, plus no
    threads with and without `lockedCount`
- [x] 2. Pull `CommentPreviewRow` and `RoomThreadSheet` out of `RecentComments` (R2.1, R2.2, R2.3, R5.1, R5.2)
  - `src/components/CommentPreviewRow.js`, with an optional `replyCount`
  - `src/components/RoomThreadSheet.js`: wires `addComment`, `toggleLike`
    and `retryComment` for `{ bookId, roomId, roomName, thread }`
  - `RecentComments` uses both, and the lobby looks and behaves exactly as
    before
- [x] 3. `RoomCommentsScreen` with the list, header and sort (R2.1, R2.2, R2.3, R2.5, R3.1, R3.2, R3.3, R3.4, R4.1, R4.2, R7.1, R7.2, R7.3)
  - `SeeAllHeader` with title, subtitle and the Newest / By page sort pill
  - `FlatList` over `buildCommentRows`, with page header rows, the lock row,
    and a scroll to top on sort change
  - `ReadableColumn` on iPad, sizes from `useLayout`, `DS` tokens only
  - `useScreenTracking('RoomCommentsScreen')`
- [x] 4. Threads from the list (R5.1, R5.2, R5.3, R5.4)
  - A row tap opens `RoomThreadSheet` and calls `markThreadRead`
  - The open thread is looked up by `anchorKey` on each render, so it
    updates live and closes when it's gone
- [x] 5. Loading, error, empty and refresh states (R6.1, R6.2, R6.3, R6.4, R6.5, R6.6, R6.7)
  - Cached list first; a spinner on the first load; the failed state with
    Try again (the `attempted` flag from design.md)
  - `RefreshControl`, plus reconnect through `useActiveRoomBook`
  - "No comments yet" and "Nothing unlocked yet", and the no-book guard
- [x] 6. Removed-room exit (R8.1)
  - `removedRoomIds`, `useIsFocused`, a toast, then `goBack`, as in the lobby
- [x] 7. Route and entry points (R1.1, R1.2, R1.3, R1.4)
  - `MainStackNavigator`: the `RoomComments` route
  - `RecentComments`: "See all" next to the eyebrow when it has a readable
    row; `RoomLobbyScreen` passes `onSeeAll` in both layouts
  - `HomeScreen`: `NewInRooms` `onSeeAll` → `RoomComments`
  - `docs/diagrams/navigation-map.mmd`: the two new edges
- [x] 8. Run Jest and update any tests that match the lobby or Home copy (R1.3, R2.1)
  - `yarn test`; fix anything that breaks because of task 2's move or task
    7's new link

Tasks 9–12 replace the first build's list with the layouts picked on
2026-11-24 (C for Newest, B for By page). They supersede `buildCommentRows`
(task 1), `CommentPreviewRow` (task 2) and the cards of task 3.

- [x] 9. Row helpers (R2.1, R2.3, R2.4, R2.6, R2.7, R2.8, R3.1, R3.2, R4.1, R9.1, R9.2, R9.3)
  - `buildChatRows`, `buildPassageRows` and `readable.js`, with tests;
    `buildCommentRows` and its test go
  - `placeholderText` moves to `src/utils`
- [x] 10. `ChatMessage` and `PassageCard` (R2.1, R2.2, R2.3, R2.7, R2.9, R7.3, R9.1, R9.2, R9.3, R9.4)
- [x] 11. `RoomCommentsScreen` on the two lists (R2.5, R2.10, R3.1, R3.3, R3.4, R4.1, R5.1, R5.3, R5.4, R6.5, R7.1, R7.2)
  - Inverted stream for Newest, plain list for By page, the hint line
  - Update the screen test
- [x] 12. Put the lobby's row back in `RecentComments`, and drop `CommentPreviewRow` (R1.1)
  - Only the lobby uses it now, so there's nothing left to share
- [x] 13. Lint and the full Jest suite
- [x] 14. Speak the times, sending and failed states, and "N more in between" in VoiceOver (R2.11, R9.5)
  - Found after the screen was merged (#79): the labels left them out

## Acceptance
<!-- Checked one requirement at a time once every task is done, before the
commit. One line per criterion: "- [x] R1.1 <short> — how it was checked".
A partial or waived one stays unticked with the reason. -->
- [x] R1.1 Lobby card shows See all — Jest (RecentComments.test.js); seen on device in Night owls
- [x] R1.2 Lobby See all opens Room comments — code: both lobby layouts pass onSeeAll; tapped on device
- [x] R1.3 Home See all opens Room comments for the newest row's room — code: NewInRooms passes items[0].room; simulator and device
- [x] R1.4 No See all when only locked — Jest; seen on device in Seed · All ahead
- [x] R2.1 Chat stream: one message per comment and reply, newest at the bottom — Jest; device
- [x] R2.2 Unread dot — device
- [x] R2.3 Passage tag, or what a reply answers — Jest; device
- [x] R2.4 Placeholders get no message; their replies name them — Jest; device
- [x] R2.5 Header title and subtitle — Jest; device
- [x] R2.6 Day separators — Jest; device
- [x] R2.7 Same person in a row is grouped, time still shown — Jest; device
- [x] R2.8 "N new" marker — Jest; device
- [x] R2.9 Sending… and Couldn't send — Sending… on device with the API stopped; Couldn't send by Jest only
- [x] R2.10 Hint where the message box would be — Jest; device
- [ ] R2.11 VoiceOver speaks the whole message — waived: Jest only, not heard on a device (user chose to ship without the iPad check)
- [x] R9.1 A card per passage — Jest; device
- [x] R9.2 First and latest message — Jest; device
- [x] R9.3 N more in between · N new — Jest; device ("· N new" by Jest only)
- [x] R9.4 New marks — Jest; device
- [ ] R9.5 VoiceOver speaks the whole card — waived: Jest only, not heard on a device (user chose to ship without the iPad check)
- [x] R3.1 Opens on Newest, at the newest message — Jest; device
- [x] R3.2 By page order — Jest; device
- [x] R3.3 Each view starts from its beginning — device; code: the list is keyed by sort
- [x] R3.4 Sort resets on reopen — device; code: local state
- [x] R4.1 Lock line last, not tappable — Jest; device
- [x] R4.2 No locked text shown — device; code: the server sends only a count
- [x] R5.1 Tap opens sheet, marks read — Jest; device
- [x] R5.2 Reply, like, retry, ⋯ menu — reply and like on device, replies seen in the database; retry and the rest of the ⋯ menu are the lobby's sheet, unchanged
- [x] R5.3 View updates live; sheet closes when thread is gone — Jest; device
- [x] R5.4 Unread marks clear — device
- [x] R6.1 Cached first, then fetch — code: useActiveRoomBook loads on open, rows read the store
- [x] R6.2 First-load indicator — Jest; code
- [x] R6.3 Error with Try again — Jest; simulator with a book that can't load
- [x] R6.4 Failed refresh keeps the list — Jest; device with the API stopped
- [x] R6.5 Pull to refresh — Jest; device
- [x] R6.6 Refetch on reconnect — device: API stopped, then started
- [x] R6.7 Empty states — Jest; simulator, Quiet room and All ahead
- [x] R7.1 Phone layout — device
- [x] R7.2 iPad ReadableColumn, rotation — iPad simulator, rotation and split view
- [x] R7.3 DS tokens, no lines — code: raw spacings swapped for tokens during this check; dot and icon sizes have no token
- [x] R8.1 Removed room exits — Jest; simulator: a room the API answers 404 for

## Notes
<!-- One line per change from design.md: "Task 3: used X instead of Y because …" -->
- Task 2: `CommentPreviewRow` also takes `latestAt` for R2.3's "· latest 2h", and got its own render test (`src/components/__tests__/CommentPreviewRow.test.js`).
- Task 3: `useScreenTracking()` takes no name (it reads the route), so it's called bare. Each row is its own card with a spacer between them, and only the rows sit in `ReadableColumn` on iPad; the header keeps the See-all views' full width. Added `__tests__/RoomCommentsScreen.test.js`.
- Task 5: the empty, error and no-book messages render in `ListHeaderComponent`, not `ListEmptyComponent`, because "Nothing unlocked yet" has to sit above a lone lock row. The empty-state line says "Long-press a passage in the reader to start one.", matching the composer entry in docs/COMMENTS_6a_6b.md. The list got `testID="room-comments-list"` for the pull-to-refresh test.
- Task 7: the lobby card's eyebrow and "See all" reuse Home's `SectionHeader` (eyebrow form) rather than a new link style. Added `src/screens/roomLobby/__tests__/RecentComments.test.js` for R1.1 and R1.4.
- Task 8: the full Jest suite passed with no existing test needing changes (43 suites, 342 tests).
- Task 10: `clockTime` swaps the narrow no-break space iOS puts before AM/PM for a plain one, which Manrope needs.
- Task 11: the stream has a small top margin so messages scroll clear of the header's subtitle.
- Task 13: 43 suites, 351 tests; no existing test outside this feature changed.
