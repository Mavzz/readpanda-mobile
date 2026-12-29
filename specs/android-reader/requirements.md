# Android reader: Requirements

Status: Approved <!-- Draft → Approved -->
Design handoff: none (matches the iOS reader; the comment layer is docs/COMMENTS_6a_6b.md)

## Goal
ReadPanda is social: a room only works if everyone in it can read. On Android,
opening a book shows "PDF viewing is currently only supported on iOS", so nobody
on Android can take part. This gives Android a reader where iPhone and Android
readers share the same threads on the same passages. The one thing that could
sink it, the two platforms reading a PDF's text differently, is proved first
(R1) before the rest is built.

## Out of scope
- Margin trimming (specs/reader-fit) and shelf prefetch (specs/offline-first R6).
  Both follow in their own specs.
- Tablet layouts. A tablet gets the phone layout.
- In-book search. The button on iOS isn't connected to anything yet, so Android
  leaves it out.
- A selection that runs across a page break.
- Google sign-in, Apple sign-in, push, purchases and the widget on Android, and
  the Play Store release. The reader is tested with an email account.
- Any change to the iOS reader.

## Flows

The spike, which decides whether the server has to change:

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer (Mac)
    participant K as PDFKit (iPhone's engine)
    participant P as PDFium (Android's engine)
    participant C as Comparison
    Dev->>K: read 200 passages from 5 real books (R1.1)
    Dev->>P: read the same 200 passages (R1.1)
    K-->>C: text and positions
    P-->>C: text and positions, cleaned up
    C-->>Dev: same words? same thread key? (R1.2, R1.3)
    alt every thread key matches
        Dev->>Dev: carry on, backend unchanged (R1.4)
    else some still differ after cleanup
        Dev->>Dev: change how the server matches passages (R1.5)
    end
    Dev->>P: repeat on an Android phone with a real iPhone comment (R1.6)
```

An iPhone comment read and answered on Android:

```mermaid
sequenceDiagram
    autonumber
    actor I as iPhone reader
    participant API
    participant App as Android app
    participant N as Android reader (native)
    actor A as Android reader
    I->>API: comments on a passage
    A->>App: opens the same book in the room
    App->>API: comments for this room and book
    API-->>App: unlocked threads
    App->>N: threads to draw
    N->>N: find the words on that page (R5.1)
    alt words found
        N-->>A: passage tinted, dot in the margin (R5.1, R5.4)
    else words not found
        N-->>A: drawn at the saved position (R5.2)
    else file is a different edition
        N-->>A: not drawn (R5.3)
    end
    A->>N: taps the passage or dot
    N->>App: thread opened
    App-->>A: comment sheet, thread marked read (R6.1, R6.2)
    A->>App: replies
    App->>API: reply on the same thread (R6.3)
    API-->>I: reply shows in the same conversation
```

A new comment or highlight from Android:

```mermaid
sequenceDiagram
    autonumber
    actor A as Android reader
    participant N as Android reader (native)
    participant App as Android app
    participant API
    A->>N: long-presses and drags over a passage (R4.1)
    N-->>A: menu: Copy, Highlight, Comment (R4.2)
    alt Highlight
        N->>App: page, cleaned text, position, file hash (R4.4, R4.5)
        App->>API: save highlight
    else Comment (room books only)
        App-->>A: sheet with the passage quoted (R4.3)
        A->>App: writes and sends
        App->>API: page, cleaned text, position, file hash (R4.5)
        alt someone already commented on these words
            API-->>App: joins their thread (R1.3)
        else first comment here
            API-->>App: new thread
        end
    end
    N-->>A: passage drawn (R5.1)
```

Opening a book:

```mermaid
sequenceDiagram
    autonumber
    actor A as Android reader
    participant N as Android reader (native)
    participant D as Device storage
    participant S as Book storage
    A->>N: opens a book
    N->>D: downloaded before?
    alt on the device
        D-->>N: file
        N-->>A: opens at the saved page, no network (R2.1, R7.2)
    else online
        N->>S: download
        S-->>N: PDF
        N->>D: keep a copy (R7.1)
        N-->>A: opens at the saved page (R2.1)
    else offline
        N-->>A: offline message (R7.3)
        Note over N: retries when the connection returns (R7.4)
    else failed
        N-->>A: "Couldn't open this book", with Retry (R7.5)
    end
```

## Requirements

### R1. The spike: one passage, one thread
**User story:** As a reader in a mixed room, I want my friend's comment on the
words they picked, and mine on those words in the same conversation.

**Acceptance criteria**
1. THE spike SHALL compare PDFKit and PDFium on at least 200 passages from at
   least 5 ReadPanda books, including passages that cross lines, break a word
   with a hyphen, and contain curly quotes, dashes, accents, ligatures and
   italics.
2. WHEN a passage saved by one engine is looked up in the other THE place found
   SHALL cover the same words, for every passage compared.
3. WHEN the same words are selected on iPhone and Android THE server SHALL give
   both the same `anchor_key`, for every passage compared.
4. IF R1.3 holds with cleanup in the Android app alone THEN the backend SHALL
   stay unchanged.
5. IF some keys still differ THEN THE server SHALL match passages with a rule
   that ignores the differences found, and existing comments' keys SHALL be
   updated to that rule with no comment lost or moved to the wrong passage.
6. WHEN a comment is made on a real iPhone THE Android app on a phone or
   emulator SHALL draw it on the same words, and a comment on those words from
   Android SHALL join that thread on both devices.
7. THE reader tasks after the spike SHALL NOT start until its results are
   written up in `spike.md` and R1.2 and R1.3 pass.

### R2. Opening and moving through a book
**User story:** As a reader, I want my book to open where I left it and move
smoothly.

**Acceptance criteria**
1. WHEN a book opens THE reader SHALL go to the saved page, and SHALL NOT report
   any other page as progress on the way there.
2. WHILE Settings → Page turning is Scroll THE reader SHALL scroll the pages
   vertically as one run, fitted to the width.
3. WHILE Settings → Page turning is Page THE reader SHALL show one whole page,
   turned with a sideways swipe.
4. WHEN the page changes THE reader SHALL report it once, so that progress saves
   and comments unlock as on iOS.
5. THE reader SHALL zoom with a pinch, up to 3× the fitted size, redrawn sharp
   once the pinch ends.
6. WHEN the device rotates THE reader SHALL refit the page and keep the page
   being read on screen.
7. THE reader SHALL save each book's chapter starts from the PDF's outline, by
   the same rule as iOS.
8. WHILE a 500-page book is scrolled from end to end THE app SHALL NOT run out
   of memory on a phone with 3 GB of RAM.

### R3. Header and scrubber
**User story:** As a reader, I want the same controls as on iPhone.

**Acceptance criteria**
1. THE header SHALL show Back and the book's title on one line, and WHERE the
   book has a room, the comment button with a dot when there are unread comments.
2. WHEN the comment button is tapped THE app SHALL open the page's own thread, or
   an empty sheet for that page if there isn't one.
3. WHEN the comment button is held and the book is in more than one room THE app
   SHALL offer the room picker.
4. THE scrubber SHALL show progress, "{page} / {total}", ticks where there are
   unlocked comments (merged when closer than 4% of the track), "{n} waiting
   behind you" and "{m} later in the book", hiding either count at 0.
5. WHEN "waiting behind you" is tapped THE reader SHALL open the earliest unread
   thread.
6. WHEN the system Back button or gesture is used THE app SHALL close the open
   sheet first, then clear a selection, then leave the book.

### R4. Selecting a passage
**User story:** As a reader, I want to pick out the exact words I mean.

**Acceptance criteria**
1. WHEN the reader long-presses a word THE reader SHALL select it and show two
   handles that extend the selection by whole words within that page.
2. WHILE there is a selection THE reader SHALL offer Copy and Highlight, and
   Comment WHERE the book has a room.
3. WHEN Comment is chosen THE app SHALL open the sheet with the passage quoted.
4. WHEN Highlight is chosen THE app SHALL save a personal highlight, in solo
   books too.
5. WHEN a passage is saved THE reader SHALL send the page, the cleaned text (at
   most 1000 characters), one rectangle per line as fractions of the page's crop
   box from its bottom left, and the file's SHA-256, the same as iOS.
6. IF a page has no text (a scan) THEN a long press SHALL select nothing and
   commenting on the whole page SHALL still work.

### R5. Marks on the page
**User story:** As a reader, I want to see where people are talking.

**Acceptance criteria**
1. THE reader SHALL tint the words of each comment thread and personal highlight
   in the iOS colours, finding them by their text on the page they were saved on.
   Where the words appear more than once, the place nearest the saved position is
   used.
2. IF the words can't be found THEN THE reader SHALL use the saved position.
3. IF a mark was saved from a different file (its hash differs) THEN THE reader
   SHALL NOT draw it.
4. THE reader SHALL show one margin dot per thread beside its first line: 22dp
   with the unread count ("9+" past nine) while unread, 12dp when read.
5. WHEN a dot or commented passage is tapped THE app SHALL open its thread.
6. WHEN a personal highlight is tapped THE reader SHALL offer Remove highlight,
   and Comment WHERE the book has a room.
7. THE marks SHALL stay on their words while scrolling, turning pages and
   zooming, and SHALL never be written into the PDF.
8. WHERE a book has no room THE reader SHALL show no comment button, dots, ticks or counts.

### R6. The comment sheet
**User story:** As a reader, I want to follow and join a conversation without
leaving the page.

**Acceptance criteria**
1. WHEN a thread opens THE reader SHALL bring its passage into view above the
   sheet.
2. WHEN a thread opens THE app SHALL mark it read, clearing its dot and counts.
3. THE sheet SHALL support reply, like, retry, edit a refused comment, delete,
   report and block, as it does elsewhere in the app.
4. WHEN the keyboard is open THE text box and Send button SHALL stay visible.
5. WHILE the sheet is open THE Offline pill SHALL NOT cover the text box.

### R7. Downloads and offline
**User story:** As a reader, I want a book I've opened to open again anywhere.

**Acceptance criteria**
1. WHEN a book is downloaded THE reader SHALL keep a copy on the device, dropping
   the least recently opened once copies pass 500 MB.
2. WHEN a kept book is opened THE reader SHALL use the copy, without a network
   request, even though its link changes each time.
3. IF the book isn't on the device and there's no connection THEN THE app SHALL
   say so with the same words as iOS.
4. WHEN the connection returns while that message shows THE reader SHALL download
   the book by itself.
5. IF a book fails to open for any other reason THEN THE app SHALL show
   "Couldn't open this book" with Retry, and SHALL log the detail.

### R8. Page themes
**User story:** As a reader, I want the page theme I picked in Settings.

**Acceptance criteria**
1. THE reader SHALL draw pages in Paper, Sepia or Night to the same rules as
   specs/page-theme R2 to R4, from the first frame.
2. WHILE the theme is Sepia or Night THE reader SHALL draw pictures in their own
   colours, except a page that is one large scan in Night, which is inverted.
3. IF a picture's position can't be worked out THEN THE reader SHALL draw it with
   the rest of the page.
4. WHILE the theme is Night THE text inside a tinted passage SHALL have at least
   4.5:1 contrast.

### R9. Android versions, accessibility and iOS
**User story:** As a reader on any Android phone, I want the reader to work for me.

**Acceptance criteria**
1. THE reader SHALL run on Android 7 (API 24) and later, including phones that
   use 16 KB memory pages.
2. THE reader SHALL keep its controls clear of the status bar, camera cutout and
   navigation bar.
3. WHILE TalkBack is on THE page's text, every button and every margin dot SHALL
   be reachable and spoken with the same labels as on iOS.
4. THE iOS reader SHALL behave exactly as before.

## Open questions
- [ ] Which 5 books to compare? Proposed: three from the Gutenberg import and two
  uploaded by authors, as those weren't made by our own PDF printer.
- [ ] What is the oldest or cheapest Android phone you can test on? R2.8 assumes
  one with 3 GB of RAM; an emulator set to 3 GB is the fallback.
