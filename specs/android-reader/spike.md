# Android reader: Spike results

Status: Part 1 in progress. Desktop comparison done (task 2). The rough reader
passes on an Android 7 emulator; a real iPhone and Android phone are still to do
(task 6).

## Result
**The server has to change (R1.5).** Marks land on the right words both ways, but
Android can't reproduce iPhone's text well enough to share threads by itself.

240 passages from 5 books (Cranford, Alice's Adventures in Wonderland,
Middlemarch, The Dunwich Horror, Carmen), run on a Mac with
`scripts/anchor-parity/run.sh`:

| | Passages |
|---|---|
| Same words selected by both engines | 240 / 240 |
| iPhone's passage found on Android (R1.2) | 240 / 240 |
| Android's passage found on iPhone (R1.2) | 240 / 240 |
| Same thread, text as PDFium gives it | 137 / 240 |
| Same thread, after `clean()` in the app | 162 / 240 |
| Same thread, after `clean()` and the new server rule (R1.3) | 240 / 240 |

R1.2 and R1.3 pass on the desktop; task 6 repeats them on Android.

## On Android (task 6)
The 48 passages from The Dunwich Horror, on an Android 7 emulator with the rough
reader and a local API running the new server rule. The iPhone side is what PDFKit
gave on the Mac, posted as comments, not a real iPhone.

| | Passages |
|---|---|
| iPhone's mark covers the right words, full line height (R1.2) | 48 / 48 |
| Dragging over the same words gives the same text | 48 / 48 |
| Android comment joins the iPhone's thread (R1.3) | 3 / 3 tried |

## What differs
1. **Line-end hyphens.** PDFium gives `fire`, `U+FFFE`, `light`; PDFKit gives
   `fire-`, a newline, `light`. Android can fix this.
2. **Extra line breaks from PDFKit.** Where the font tucks two characters close
   together, PDFKit starts a new line: `him.”` is read as `him.`, newline, `”`.
   Also seen in `Matty’s`, `I’ve` and `”—`. The server turns the newline into a
   space, so the key differs. It is most of the failures, as nearly all dialogue
   has it. Over the 152 pages where both engines read the same letters, it
   happened 566 times, and a given pair of characters in a given book was either
   always split or never.
3. **A lost letter.** On two pages of The Dunwich Horror PDFium drops an f from a
   double f: `Chif res` for `Chiffres`. Four places in 154 pages, one of them in
   a compared passage. The file is fine: both f's are in it. Georgia's italic f
   is drawn wider than the space it takes up, so two in a row overlap, and
   PDFium drops the second.

## Why not in the app alone
The second difference depends on the font's spacing, not the text. Android would
have to imitate an undocumented PDFKit habit from glyph positions, and any iOS
update could change it.

## The rules
**App, `clean()`:** `U+FFFE` becomes a hyphen and a newline, `\r\n` becomes `\n`,
then trim and cap at 1000. It's worth doing with the server rule in place: iPhones
look for the exact text first, and now find it for 154 of the 240 passages, up from
12. The rest use the saved position, which was right every time.

**Server, `anchorKey()`:** lowercase, then drop all whitespace, and every hyphen:
`-`, `U+00AD`, `U+2010`, `U+2011`, `U+FFFE`. Count a run of f's as one. En and
em dashes stay. If nothing is
left (a passage that is only a hyphen), use today's rule, so it can't turn into the
page's own thread.

**Does it merge different passages?** Over 1.66 million selections of up to 40
words on the same pages, 97 pairs of differently worded passages elsewhere on a page
came to share a key. 82 are "of" and "off", and eleven differ only by a hyphen or by
spacing round punctuation. Four are other words: a way / away, up on / upon,
of ten / often, a long / along. None is longer than two words.
It takes two readers each commenting on just those words, on the same page. That's
rare, and the worst outcome is two short comments in one thread.

## Open
- The Android library bundles its own, older build of PDFium. On an Android 7
  emulator it read all 31 compared pages of The Dunwich Horror, and its 48
  passages, exactly as above. The other four books haven't been run through it.
- Passages over about 1000 characters may still split. Each side cuts the text
  there, and iPhone's extra line breaks make it cut sooner. The longest compared
  was 40 words.
