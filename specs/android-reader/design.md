# Android reader: Design

## Approach

**Spike first.** iPhone reads PDFs with PDFKit; Android will use PDFium. Two
separate things depend on both reading the same text:

- *Where a mark is drawn.* Low risk: the words are searched for on their page,
  and the saved rectangles are the fallback.
- *Which thread a comment joins.* The real risk. `anchorKey()` in
  `packages/api-go/internal/handlers/comments.go` hashes the page and the
  lowercased, space-collapsed text. One different character is a new thread.

An early check with a Chrome-printed test page (how Gutenberg books are made)
showed PDFium returning "well-known", broken at a line end, as `well`, `U+FFFE`,
`known`, while other line-end hyphens came back as `‐` plus a line break. The
server doesn't ignore any of those. We don't yet know what PDFKit returns for
the same page; it only runs on a Mac.

So the first half of the spike runs on the Mac, with no Android build: a Swift
script dumps PDFKit's text and rectangles, a Python script (`pypdfium2`, the same
engine) dumps PDFium's, and a third compares them. The second half repeats it on
Android with a real iPhone comment.

**Cleaning text.** `PassageText.kt` has two jobs, kept apart:
- `clean()` makes the text *to save* match PDFKit's, following the rules the
  spike finds. The target is what iOS already sends, since iOS won't change.
- `find()` compares loosely, ignoring spaces, every kind of hyphen, `U+FFFE` and
  soft hyphens, expanding ligatures and ignoring case. It keeps a map back to
  character positions. This only decides where to draw, so it can be forgiving.

The spike showed `clean()` isn't enough (`spike.md`), so `anchorKey()` gets a
looser rule, ignoring spaces, hyphens and doubled f's, and a script recalculates stored keys from `page` and `anchor_text` (R1.5). Threads
that then share a key merge, which is intended. The new rule must not merge
different passages, so the script lists every merge before writing anything.

**Native page, shared furniture.** Kotlin draws only the page area: pages,
selection, marks and dots. The header, scrubber, status messages and sheet are
React Native. iOS drew the header and scrubber natively because PDFKit reports on
every scroll tick; the Kotlin view reports only when the page really changes. It
means `DS` tokens and `CommentThreadSheet` (already used on Home and in rooms)
are used as they are, instead of porting about 1,300 lines of Swift.

**PDFium** comes from `io.legere:pdfiumandroid` 1.0.32 (Apache 2.0, built
for 16 KB pages). It gives rendering, characters, character boxes, crop box and
outline. Later versions don't load on Android 7. It has no screen of its own, so scrolling, zoom and selection are ours.
`react-native-pdf` is removed: nothing imports it, and it pulls in version 1.0.24
of the same library.

**Drawing.** PDFium isn't thread-safe, so one background thread owns the document.
Pages render to bitmaps at the fitted size, for the visible pages and one either
side, and a zoomed page re-renders only its visible area. Themes are applied when
the bitmap is painted: a colour filter for Sepia (multiply) and Night (invert),
with pictures painted unfiltered. Marks go on top, multiplied in Paper and Sepia,
laid over at 0.8 strength in Night, as `ThemedPdfPage.swift` does.

**What the library leaves out** comes from a small C++ file, `reader_pdfium.cpp`,
which looks PDFium's own functions up in the bundled `libpdfium.so` and is given
the library's page pointers (`pagePtr`). Tried out in task 5:
- *Line boxes.* The library only gives each letter's outline, up to 4 points short
  of the line. `FPDFText_GetLooseCharBox` gives the full height, as iPhone does.
- *Picture positions.* `FPDFPage_GetObject`, and `FPDFPageObj_GetBounds` for each
  picture. One inside a form also goes through the matrix of each form round it.

`getPageCropBox()` is all -1 when a PDF doesn't set one, as ours don't.
`getPageBoundingBox()` is right either way, but with top and bottom swapped.

## Files
| File | Change |
|------|--------|
| `scripts/anchor-parity/pdfkit_dump.swift`, `pdfium_dump.py`, `compare.py` | new: the desktop comparison. Books and full results stay out of git |
| `scripts/anchor-parity/fixture.py`, `android/app/src/test/resources/passages.json` | new: the compared passages with a few words around each, for the unit tests |
| `specs/android-reader/spike.md` | new: results and the decision on the server |
| `android/app/src/main/java/com/readpanda/app/reader/PdfDocumentHost.kt` | new: opens the file, owns the PDFium thread, renders, chapters |
| `…/reader/PassageText.kt` | new: `clean()` and `find()`; no Android classes, so it has plain unit tests |
| `…/reader/Anchors.kt` | new: line rectangles ↔ crop-box fractions |
| `…/reader/ManuscriptCache.kt` | new: download, keep, prune, SHA-256 |
| `…/reader/ReaderPageView.kt` | new: scroll and page modes, zoom, themes, marks, dots, touch |
| `…/reader/ReaderSelection.kt` | new: long press, handles, floating menu |
| `…/reader/ReaderViewManager.kt`, `ReaderPackage.kt` | new: registers `RNPdfViewer` |
| `android/app/src/main/cpp/reader/reader_pdfium.cpp`, `cpp/CMakeLists.txt` | new: line boxes and picture positions. Not beside `CMakeLists.txt`: a `.cpp` there replaces React Native's startup code |
| `android/app/src/test/…` | new: unit tests for text, anchors and cache pruning |
| `android/app/src/main/java/…/MainApplication.kt`, `MainActivity.kt` | modified: register the package; what react-native-screens needs at start |
| `android/app/build.gradle` | modified: PDFium, native build, JUnit |
| `package.json`, `yarn.lock` | modified: `react-native-pdf` removed |
| `android/app/proguard-rules.pro` | modified: `react-native-pdf`'s rule replaced by PDFium's |
| `src/components/PdfViewer.ios.js` | renamed from `PdfViewer.js`, Android branch removed |
| `src/components/PdfViewer.android.js` | new: same props; puts the page, header, scrubber, status and sheet together |
| `src/components/reader/ReaderHeader.js`, `ReaderScrubber.js`, `ReaderStatus.js` | new: used by Android only |
| `src/screens/ManuscriptScreen.js` | modified: the "only supported on iOS" branch goes; passes `bookId` and `roomId` |
| `src/styles/global.js` | modified: tokens for the comment fill, dots and highlight colours, now only in Swift |
| `packages/api-go` (`readpanda` repo): `internal/anchor`, `cmd/rekey-comments`, `comments.go` | modified: the matching rule in `spike.md` (R1.5) |

## Data and state
- No new stores or endpoints. `ManuscriptScreen` keeps the comments, highlights,
  progress and room logic it has.
- Native view props match iOS, less the furniture it doesn't draw: `url`,
  `initialPage`, `pageMode`, `pageTheme`, `threads` (anchor and unread count
  only), `highlights`, `hasRoom`, plus `colors` from `DS` so Kotlin has no copy of
  the tokens, `focus` (a thread to bring into view) and `reloadKey` for Retry.
- Events: `onPageChanged`, `onLoadComplete`, `onError { message, offline }`,
  `onThreadOpened`, `onCommentPassage`, `onCreateHighlight`, `onRemoveHighlight`,
  `onSelectionChange` (so Back can clear it).
- Books are kept in the app's cache folder, named by a SHA-256 of host and path
  (the query changes with every signed link), capped at 500 MB.
- The view registers the classic way, as the iOS one does, through React Native's
  compatibility layer. Task 4 confirms that works on 0.84.

## Navigation
None. `ManuscriptScreen` keeps its route and params.

## Edge cases
- **Offline, not downloaded:** message, then a retry when `connectivityStore` says
  we're online, by changing `reloadKey`.
- **Expired link or error page:** only a file PDFium can open is kept. A kept file
  that no longer opens is deleted and downloaded again.
- **Closed or switched mid-download or mid-render:** the work is cancelled and its
  result dropped.
- **Rotated pages, or a crop box that doesn't start at zero:** all positions go
  through `Anchors.kt`, tested on both.
- **Pages of different sizes:** each is fitted to the width on its own.
- **Text repeated on a page:** Android takes the match nearest the saved position.
  iOS takes the first, so the two can differ there. That's an iOS fix for later.
- **Comment sent while the sheet is open:** a draft has no key until the server
  answers, so it's matched on page and text, as `SheetTarget` does on iOS.
- **Selection across two pages (iPhone):** filed under the first page. Android
  finds no match for the whole text and uses the saved rectangles.
- **Android reclaims the cache:** the book downloads again.
- **System Back:** closes sheet, then selection, then the book.

## Alternatives considered
- **`react-native-pdf`:** displays pages only; no text selection or positions.
- **Android's built-in `PdfRenderer`:** no text access on most of the versions we
  support.
- **Jetpack's PDF viewer:** has selection, but not back to Android 7.
- **PDF.js in a web view:** one more engine to match, heavier on cheap phones, and
  slow with long books.
- **One new reader for both platforms:** would put the working iOS reader at risk.
- **Sending PDFKit-style text from the server for every book:** exact, but needs a
  Mac in the import and upload pipeline.
