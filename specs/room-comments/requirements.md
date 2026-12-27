# Room comments: Requirements

Status: Approved <!-- Draft → Approved -->
Design handoff: none for the list itself. The handoff only says Home's "See
all" opens "that room's comment list" (docs/handoff/ipad-support/IPAD_AND_HOME_14_16.md,
"New in your rooms"). Two layouts were drawn for this spec and picked on
2026-11-24, after the first build: C "Chat stream" for Newest and
B "Passage threads" for By page. The header follows the See-all views
(10c–10e, `SeeAllHeader`), and the rest follows docs/DESIGN.md.

## Goal
A room's conversation can't be read in full anywhere outside the reader. The
lobby's "Recent · unlocked for you" card shows the 3 newest threads (6 on
iPad landscape), and Home's "New in your rooms" shows 3 across all rooms.
Its "See all" just opens the lobby, which shows the same 3. A reader who
wants to catch up on what the room has said has to page through the book
looking for comment dots.

This adds a Room comments screen: every comment the reader has unlocked in a
room's current book, with the rest shown as a locked count. Newest reads
like a chat, for catching up on what's new. By page groups the talk by
passage, for reading along with the book. Neither has a message box: a tap
opens the thread in the existing sheet, where they can reply, like, retry
and report as they already do.

## Out of scope
- Opening the reader at a comment's passage. The reader only opens at the
  saved page today, and this spec doesn't change that.
- Writing from the list: no message box or send button. Comments anchor to
  a passage, so they start in the reader. Replies go through the sheet.
- Marking comments read by scrolling past them. Only opening a thread does.
- A list that spans rooms. Home's "See all" opens one room.
- Comments on the room's earlier books. The list covers the current book only.
- Filters (unread only, mine), search, and "Mark all as read"
- Remembering the sort choice between visits
- A thread pane beside the list on iPad. Threads open in the sheet there too.
- Backend changes. `GET /room/{roomId}/book/{bookId}/comments` already
  returns every unlocked thread and a `locked_count`.

## Flows
The picture first; the numbered requirements below are the exact rules.

### Open the list from the lobby and read a thread
```mermaid
sequenceDiagram
    autonumber
    actor R as Reader
    participant Lobby as App (Room lobby)
    participant List as App (Room comments)
    participant Store as commentsStore
    participant API

    R->>Lobby: Taps "See all" on Recent · unlocked for you (R1.1)
    Lobby->>List: Push RoomComments with the room (R1.2)
    List->>Store: Read byBook[bookId] for the room's book
    Store-->>List: Cached threads, if any, shown at once (R6.1)
    List->>API: GET /room/{id}/book/{bookId}/comments (R6.1)
    alt Loaded
        API-->>Store: threads and locked_count
        Store-->>List: Chat stream at its newest message, locked count last (R2.1, R3.1, R4.1)
    else Failed with nothing cached
        List-->>R: "Couldn't load comments" and Try again (R6.3)
    else Failed with a cached list
        List-->>R: Keeps the cached list (R6.4)
    end
    opt Switch to By page
        R->>List: Sort pill, then By page (R3.2)
        List-->>R: A card per passage, in page order (R3.2, R9.1)
    end
    R->>List: Taps a message or a card (R5.1)
    List->>Store: markThreadRead
    List-->>R: CommentThreadSheet for that thread (R5.1)
    R->>List: Replies, likes or reports (R5.2)
    Store-->>List: The view updates while the sheet stays open (R5.3)
```

### Open the list from Home
```mermaid
sequenceDiagram
    autonumber
    actor R as Reader
    participant Home as App (Home)
    participant List as App (Room comments)

    R->>Home: Taps "See all" on New in your rooms (R1.3)
    Home->>List: Push RoomComments with the room of the newest row (R1.3)
    List-->>R: That room's current book, at its newest message (R2.1, R3.1)
```

### Nothing to show, or the room goes away
```mermaid
sequenceDiagram
    autonumber
    actor R as Reader
    participant List as App (Room comments)

    alt No unlocked comments and none locked
        List-->>R: "No comments yet" message (R6.7)
    else No unlocked comments, some locked
        List-->>R: "Nothing unlocked yet" and the locked row (R6.7, R4.1)
    end
    opt An admin removes the room while the list is open
        List-->>R: Toast "This room was removed", then back (R8.1)
    end
```

## Requirements

### R1. Getting there
**User story:** As a reader in a room, I want a way from the comment previews
to the whole conversation so that I can catch up on everything I've unlocked.

**Acceptance criteria**
1. WHEN the lobby's "Recent · unlocked for you" card shows at least one
   comment THE card SHALL show a "See all" link on the right of its eyebrow.
2. WHEN the reader taps the lobby's "See all" THE app SHALL push the Room
   comments screen for that room's current book.
3. WHEN the reader taps "See all" on Home's "New in your rooms" THE app
   SHALL push the Room comments screen for the room of the newest row,
   instead of the room lobby.
4. WHEN the lobby card shows only the locked count, with no readable
   comment, THE card SHALL NOT show "See all".

### R2. Newest: the chat stream
**User story:** As a reader, I want to read the room's comments like a chat,
so that I can catch up on what's been said since I last looked.

**Acceptance criteria**
1. WHEN the screen is on Newest THE stream SHALL show one message per
   readable comment and reply, oldest at the top and newest at the bottom,
   each with the writer's name, its time, and up to 3 lines of its text.
2. WHEN a message is unread THE message SHALL show the unread dot.
3. WHEN a message is a first comment THE message SHALL carry a tag saying
   where it is: "p. N · “passage”", or "Page N" for a comment on the whole
   page. WHEN it is a reply THE message SHALL instead say who and what it
   answers, and "p. N".
4. WHEN a comment is a placeholder (deleted, or hidden after a report) THE
   stream SHALL NOT give it a message. Its replies SHALL say what the
   placeholder says ("Comment deleted") as what they answer.
5. THE header SHALL show a back button, the title "Comments", and the book
   title and room name as its subtitle.
6. WHEN the messages change day THE stream SHALL show a separator: "Today",
   "Yesterday", or the date (with the year if it isn't this one).
7. WHEN a message follows another by the same person on the same day, with
   nothing between them, THE message SHALL leave out the avatar and name.
   It SHALL still show its time.
8. WHEN the newest messages are unread THE stream SHALL show an "N new"
   marker above the oldest of that unread run. The reader's own messages
   don't break the run or count in it.
9. WHEN the reader's own reply is still being sent THE message SHALL say
   "Sending…" for its time. IF it failed THEN it SHALL say "Couldn't send".
10. WHEN the stream has messages THE screen SHALL show, where a chat has its
    message box, "Tap a comment to open its thread. To start one, long-press
    a passage in the reader."
11. WHEN VoiceOver reads a message THE app SHALL speak its writer, page,
    passage or whom it answers, its time (or "Sending…" or "Couldn't send"),
    whether it's unread, and its text.

### R9. By page: passage threads
**User story:** As a reader, I want the comments gathered by passage so that
I can follow the talk as I follow the book.

**Acceptance criteria**
1. WHEN the screen is on By page THE list SHALL show one card per thread
   with something readable, each headed by its passage (up to 2 lines) and
   "p. N", or "Whole page" for a page-level thread.
2. THE card SHALL show the thread's first readable message and its latest,
   each with avatar, name, time and up to 3 lines. A thread with one
   readable message SHALL show it once.
3. WHEN there are messages between those two THE card SHALL show "N more in
   between", and "· N new" after it when some of them are unread.
4. WHEN a shown message is unread THE card SHALL mark it "New".
5. WHEN VoiceOver reads a card THE app SHALL speak its page and passage, how
   many are unread, both messages with their writer and time, and how many
   are in between.

### R3. Order
**User story:** As a reader, I want to read the conversation either as it
happened or in the order of the book, so that I can catch up on what's new
or follow along with where I am.

**Acceptance criteria**
1. WHEN the screen opens THE screen SHALL be on Newest, at the bottom of the
   stream, where the newest message is.
2. WHEN the reader picks By page from the header's sort pill THE list SHALL
   order the cards by page, and within a page oldest first.
3. WHEN the sort changes THE view SHALL start from its beginning: the newest
   message on Newest, the first page on By page.
4. WHEN the screen opens again THE sort SHALL start as Newest.

### R4. Locked comments
**User story:** As a reader, I want to know there's more ahead without
seeing it, so that I'm not spoiled and still have a reason to read on.

**Acceptance criteria**
1. WHEN the book has comments beyond the reader's position THE list SHALL
   end with a lock line reading "N more unlock(s) as you read", in either
   sort: below the newest message on Newest, below the last card on By page.
   It SHALL NOT be tappable.
2. THE screen SHALL show nothing from locked comments except the count.
   That comes from the server's `locked_count`, which has no text.

### R5. Threads
**User story:** As a reader, I want to open a thread and take part in it
from the list, so that I don't need the reader open to reply.

**Acceptance criteria**
1. WHEN the reader taps a message or a card THE screen SHALL open `CommentThreadSheet` for
   that thread and mark the thread read.
2. WHEN the sheet is open THE reader SHALL be able to reply, like, retry a
   failed reply and use the ⋯ menu (report, block, delete), as in the lobby.
3. WHEN a reply, like or delete changes the thread THE view SHALL update in
   place. IF the thread is gone (its last comment deleted) THEN THE sheet
   SHALL close.
4. WHEN the sheet closes THE thread's unread marks SHALL be gone in both
   sorts.

### R6. Loading, errors and empty states
**User story:** As a reader, I want the list to be fast, current, and clear
about failures, so that I'm never staring at a blank screen.

**Acceptance criteria**
1. WHEN the screen opens THE screen SHALL show any comments already loaded
   for the book at once and fetch them again.
2. WHEN nothing has loaded yet and the fetch is running THE screen SHALL
   show a loading indicator.
3. IF the fetch fails and nothing was loaded before THEN THE screen SHALL
   show "Couldn't load comments." and a Try again link that fetches again.
4. IF the fetch fails and a list was loaded before THEN THE screen SHALL
   keep showing that list.
5. WHEN the reader pulls past the start of the view (up from the newest
   message on Newest, down from the top otherwise) THE screen SHALL fetch
   the comments again.
6. WHEN the phone comes back online THE screen SHALL fetch the comments
   again.
7. WHEN the book has no unlocked comments THE screen SHALL show
   "No comments yet" with a line saying comments are started from the
   reader. IF some are locked THEN it SHALL show "Nothing unlocked yet"
   above the lock row instead.

### R7. Layout
**User story:** As a reader on any device, I want the list to read
comfortably, so that long threads don't stretch across an iPad.

**Acceptance criteria**
1. WHEN on a phone THE screen SHALL be one column with the app's page gutters. The
   stream's messages SHALL line up with them, their tap highlight reaching
   into the gutter.
2. WHEN on iPad, in either orientation, the messages and cards SHALL sit in a
   `ReadableColumn`, and SHALL relayout on rotation and split view.
3. THE screen SHALL use `DS` tokens only and SHALL separate messages and cards with space
   or background shifts, not lines.

### R8. Removed rooms
**User story:** As a reader, I want to leave a room's comments when the room
is removed, so that I don't keep posting into it.

**Acceptance criteria**
1. WHEN an admin removes the room while the screen is on top THE screen
   SHALL show "This room was removed" and go back, as the lobby does.

## Open questions
- [x] Order toggle: use the See-all header's sort pill (a sheet of the two
      options), not a new row of chips. Agreed.
- [x] Newest sorts by the thread's latest activity, not by the previewed
      comment's time. Agreed, so it differs from the lobby card's order.
      Replaced on 2026-11-24 by the chat stream, which is in time order
      anyway.
- [x] Layouts: C (chat stream) for Newest and B (passage threads) for By
      page, with the sort pill switching between them.
