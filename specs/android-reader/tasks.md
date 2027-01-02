# Android reader: Tasks

Each task should be small enough to review in one diff. Tick a task when it's
done and `yarn lint:check` and `yarn jest` pass (and, from task 4,
`./gradlew :app:testDebugUnitTest`).

"Mac" and "device" mark the parts that need your machine.

**Part 1: the spike**

- [x] 1. Desktop comparison scripts (R1.1)
  - `scripts/anchor-parity/`: PDFKit dump, PDFium dump, compare
  - picks passages by word position, so both engines are asked for the same words
- [x] 2. Run it on 5 books and work out the cleanup rules (R1.1, R1.2, R1.3) — Mac
  - you run the PDFKit script; I analyse the output
  - results and the server decision go in `spike.md` (R1.4, R1.7)
- [ ] 3. The server's matching rule (R1.5)
  - needed: see `spike.md`, which has the rule
  - `readpanda` repo: `anchorKey()`, tests, a migration that lists merges first
  - written and tested; still to do: deploy, then `cmd/rekey-comments` on a copy
    of the database, then on the real one
- [x] 4. Get the Android app building and starting (R9.1) — device
  - needs `android/app/google-services.json` from the Firebase console
  - remove `react-native-pdf`; add PDFium; register a bare `RNPdfViewer`; email
    sign-in reaches Home
- [x] 5. `PassageText.kt` and `Anchors.kt` with unit tests from task 2's passages (R1.2, R1.3, R4.5, R5.1, R5.2)
  - also check that picture positions can be read (R8.2) and note the method
- [ ] 6. Prove it on Android (R1.6, R1.7) — iPhone and Android device
  - add `reader_pdfium.cpp` for line boxes (see `design.md`)
  - a rough page view: draws one page and its marks, long-press sends a comment
  - iPhone → Android and Android → iPhone, on the hardest passages from task 2
  - **stop here and review `spike.md` together before Part 2**

**Part 2: the reader**

- [ ] 7. Open and keep books: `ManuscriptCache.kt`, `PdfDocumentHost.kt` (R7.1, R7.2, R2.7)
- [ ] 8. Scroll mode: rendering, memory, resume, page reports (R2.1, R2.2, R2.4, R2.8)
- [ ] 9. Page mode, pinch zoom and rotation (R2.3, R2.5, R2.6)
- [ ] 10. `PdfViewer.ios.js` / `.android.js`, header, status messages, offline retry (R3.1, R7.3, R7.4, R7.5, R9.2, R9.4)
  - `ManuscriptScreen` loses its iOS-only branch
- [ ] 11. Scrubber (R3.4, R3.5)
- [ ] 12. Marks and margin dots (R5.1, R5.2, R5.3, R5.4, R5.7, R5.8)
  - new `DS` tokens for the colours
- [ ] 13. Selection, handles and menu; create highlights (R4.1, R4.2, R4.4, R4.5, R4.6)
- [ ] 14. Comment sheet: open, new passage, whole page, room picker (R3.2, R3.3, R4.3, R5.5, R6.1, R6.2, R6.3, R6.4, R6.5)
- [ ] 15. Highlight menu and system Back (R3.6, R5.6)
- [ ] 16. Sepia and Night, with pictures kept (R8.1, R8.2, R8.3, R8.4)
- [ ] 17. TalkBack (R9.3)
- [ ] 18. Device pass: Android 7 emulator, current Android, 16 KB emulator, a real phone; iPhone regression (R2.8, R9.1, R9.2, R9.4) — device

## Acceptance
<!-- Checked one requirement at a time once every task is done, before the
commit. One line per criterion: "- [x] R1.1 <short> — how it was checked".
A partial or waived one stays unticked with the reason. -->
- [ ] R1.1 200 passages, 5 books compared
- [ ] R1.2 Found on the same words
- [ ] R1.3 Same words, same key
- [ ] R1.4 Backend unchanged if cleanup is enough
- [ ] R1.5 Server rule and migration, if needed
- [ ] R1.6 iPhone and Android share a thread
- [ ] R1.7 Spike written up before Part 2
- [ ] R2.1 Opens at the saved page
- [ ] R2.2 Scroll mode
- [ ] R2.3 Page mode
- [ ] R2.4 Page reported once
- [ ] R2.5 Pinch zoom
- [ ] R2.6 Rotation keeps the page
- [ ] R2.7 Chapter starts
- [ ] R2.8 500 pages without running out of memory
- [ ] R3.1 Header
- [ ] R3.2 Comment button
- [ ] R3.3 Hold for room picker
- [ ] R3.4 Scrubber
- [ ] R3.5 Waiting behind you
- [ ] R3.6 System Back order
- [ ] R4.1 Long press and handles
- [ ] R4.2 Selection menu
- [ ] R4.3 Comment quotes the passage
- [ ] R4.4 Highlight saved, solo too
- [ ] R4.5 Same payload as iOS
- [ ] R4.6 Scanned page
- [ ] R5.1 Marks on the right words
- [ ] R5.2 Falls back to position
- [ ] R5.3 Other edition not drawn
- [ ] R5.4 Margin dots
- [ ] R5.5 Tap opens thread
- [ ] R5.6 Highlight menu
- [ ] R5.7 Marks stay put, never in the PDF
- [ ] R5.8 Solo book shows no comment controls
- [ ] R6.1 Passage visible above sheet
- [ ] R6.2 Marked read
- [ ] R6.3 Every sheet action
- [ ] R6.4 Keyboard
- [ ] R6.5 Offline pill clear of text box
- [ ] R7.1 Copy kept, 500 MB cap
- [ ] R7.2 Kept copy used
- [ ] R7.3 Offline message
- [ ] R7.4 Retries on reconnect
- [ ] R7.5 Failure with Retry
- [ ] R8.1 Three themes from first frame
- [ ] R8.2 Pictures keep colours
- [ ] R8.3 Unknown picture position
- [ ] R8.4 Night contrast
- [ ] R9.1 Android 7+ and 16 KB pages
- [ ] R9.2 Clear of system bars
- [ ] R9.3 TalkBack
- [ ] R9.4 iOS unchanged

## Notes
<!-- One line per change from design.md: "Task 3: used X instead of Y because …" -->
- Task 1: added `run.sh`, which runs all three scripts in order. PDFium picks the passages and PDFKit selects between the same two points on the page, since the engines may not agree on what a word is. The PDFKit dump also saves each page's text and word positions, so the cleanup rules can be worked out from one Mac run. The Swift script hasn't been compiled or run yet; that happens in task 2.
- Task 2: the server does need to change. PDFKit adds line breaks inside words and before closing quotes where the font is tightly spaced, which Android can't predict from the text. With `clean()` and the new server rule 239 of 240 passages share a key; the last is a letter PDFium drops, handled in task 3.
- Task 3: the rule moved to its own package, `internal/anchor`, and the migration is a Go command (`cmd/rekey-comments`, lists by default, `-apply` saves) instead of SQL, so stored and new keys come from the same function. A second f in a row is ignored too, which closes the spike's last passage: 240 of 240.
- Task 4: PDFium is `pdfiumandroid` 1.0.35, not 2.0.3, which needs a newer Kotlin and Android SDK than React Native 0.84 uses. It also hands over the page pointer that picture positions need (R8.2).
- Task 4: the icon font wasn't packaged on Android, so every icon was an empty box; `build.gradle` now adds it.
- Task 4 was checked on an Android 7 emulator against a local API: start, email sign-in, Home, coming back after Android kills the app. Still to check on a phone: Google sign-in and push.
- Task 5: PDFium is now `pdfiumandroid` 1.0.32. From 1.0.33 it needs `strtof_l`, which Android 7 doesn't have, so it never loads there (R9.1).
- Task 5: picture positions can be read (R8.2), including pictures inside forms and on turned or cropped pages. The same C++ file has to supply line boxes too; `design.md` has the method. The trial code wasn't kept.
- Task 5: the unit tests use the passages with 12 words either side, not whole pages, as the repo is public. They also passed once on the whole pages.
- Task 6: the rough reader (`src/components/TrialReader.js`) is only in development builds. Release builds keep the "only supported on iOS" message until task 10.
- Task 6: `commentsStore` now moves a new comment into the thread the server puts it in. It matched threads by exact text, which differs between the phones, so the comment sat in a second thread until the book was reopened. iPhone needs this too, in its next build.
- Task 6: still open until a real iPhone and Android phone have been tried both ways.
