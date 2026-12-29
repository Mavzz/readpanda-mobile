"""Picks passages from each book and records what PDFium reads for them.

PDFium is the engine the Android reader uses. Each passage is a start and an
end point on the page, so pdfkit_dump.swift can select the same words the way
a finger would, whatever text PDFKit thinks is there.

    pdfium_dump.py <books folder> <out.json>
"""
import ctypes
import json
import random
import sys
from pathlib import Path

import pypdfium2 as pdfium
import pypdfium2.raw as raw

PAGES_PER_BOOK = 60
PER_KIND = 6
# Fewer words than this often appear twice on a page, which tests luck.
MIN_WORDS = 4
MAX_WORDS = 40

HYPHENS = set("-\u00ad\u2010\u2011\ufffe")
QUOTES = set("\u2018\u2019\u201c\u201d")
DASHES = set("\u2013\u2014")
# Rarest first, so they get first pick of the pages.
KINDS = ("ligature", "line_hyphen", "accent", "italic", "dash", "quotes", "cross_line", "plain")


def read_text(text_page, start, count):
    """The text as the app gets it: FPDFText_GetText, which is UTF-16."""
    buffer = (ctypes.c_ushort * (count + 1))()
    written = raw.FPDFText_GetText(text_page, start, count, buffer)
    return bytes(buffer)[: max(0, written - 1) * 2].decode("utf-16-le", "replace")


def is_italic(text_page, index):
    flags = ctypes.c_int()
    name = ctypes.create_string_buffer(256)
    raw.FPDFText_GetFontInfo(text_page, index, name, 256, flags)
    lowered = name.value.lower()
    return b"italic" in lowered or b"oblique" in lowered


def char_box(text_page, index):
    box = raw.FS_RECTF()
    if not raw.FPDFText_GetLooseCharBox(text_page, index, box):
        return None
    if box.right <= box.left or box.top <= box.bottom:
        return None
    return [box.left, box.bottom, box.right, box.top]


def union(boxes):
    return [
        min(b[0] for b in boxes), min(b[1] for b in boxes),
        max(b[2] for b in boxes), max(b[3] for b in boxes),
    ]


def same_line(a, b):
    middle = (b[1] + b[3]) / 2
    return a[1] <= middle <= a[3] and b[0] >= a[0] - 1


def words_on(text_page):
    """Words as runs between spaces. A word broken over two lines has two
    fragments, each with its own box."""
    words = []
    current = None
    for i in range(raw.FPDFText_CountChars(text_page)):
        # A line-end hyphen is U+0002 read alone and U+FFFE in read_text().
        char = chr(raw.FPDFText_GetUnicode(text_page, i)).replace("\x02", "\ufffe")
        if char.isspace() or char == "\0":
            current = None
            continue
        box = char_box(text_page, i)
        if current is None:
            current = {"start": i, "end": i, "lines": [], "chars": ""}
            words.append(current)
        current["end"] = i
        current["chars"] += char
        if box is None:
            continue
        if current["lines"] and same_line(current["lines"][-1][-1], box):
            current["lines"][-1].append(box)
        else:
            current["lines"].append([box])
    words = [w for w in words if w["lines"]]
    for word in words:
        word["boxes"] = [union(line) for line in word["lines"]]
        word["first"] = word["lines"][0][0]
        word["last"] = word["lines"][-1][-1]
    return words


def kinds_of(words, i, text_page):
    """What makes the word at `i` worth testing."""
    word = words[i]
    chars = set(word["chars"])
    found = {"plain"}
    following = words[i + 1] if i + 1 < len(words) else None
    ends_line = following is not None and not same_line(word["last"], following["first"])
    if ends_line:
        found.add("cross_line")
    if len(word["boxes"]) > 1 or (ends_line and word["chars"][-1] in HYPHENS):
        found.add("line_hyphen")
    if chars & QUOTES:
        found.add("quotes")
    if chars & DASHES:
        found.add("dash")
    if any(0xC0 <= ord(c) < 0x250 and c.isalpha() for c in chars):
        found.add("accent")
    if any(0xFB00 <= ord(c) <= 0xFB06 for c in chars) or shares_glyph(word):
        found.add("ligature")
    if is_italic(text_page, word["start"]):
        found.add("italic")
    return found


def shares_glyph(word):
    """Whether "fi" or "fl" is one joined glyph. PDFium splits that glyph
    evenly between its letters; drawn apart, an f is wider than an i or l."""
    boxes = [box for line in word["lines"] for box in line]
    if len(boxes) != len(word["chars"]):
        return False
    widths = [b[2] - b[0] for b in boxes]
    return any(
        word["chars"][i] == "f" and word["chars"][i + 1] in "il" and abs(widths[i] - widths[i + 1]) < 0.01 * widths[i]
        for i in range(len(widths) - 1)
    )


def passage(words, middle, rng, text_page):
    """A run of words around `middle`, on one page."""
    length = rng.randint(MIN_WORDS, MAX_WORDS)
    first = max(0, middle - rng.randint(0, length - 2))
    last = min(len(words) - 1, max(first + length - 1, middle + 1))
    if last - first + 1 < MIN_WORDS:
        return None
    start, end = words[first], words[last]
    a, b = start["first"], end["last"]
    return {
        # Just inside the first and last letters, half way up the line.
        "from": [a[0] + (a[2] - a[0]) * 0.25, (a[1] + a[3]) / 2],
        "to": [b[2] - (b[2] - b[0]) * 0.25, (b[1] + b[3]) / 2],
        "firstWord": first,
        "lastWord": last,
        "text": read_text(text_page, start["start"], end["end"] - start["start"] + 1),
    }


def dump_book(path, rng):
    document = pdfium.PdfDocument(path)
    numbers = rng.sample(range(len(document)), min(PAGES_PER_BOOK, len(document)))
    pages, candidates = {}, {kind: [] for kind in KINDS}
    opened = {}
    for number in numbers:
        page = document[number]
        text_page = page.get_textpage()
        words = words_on(text_page)
        if len(words) < MIN_WORDS:
            continue
        opened[number] = (page, text_page, words)
        for i in range(len(words)):
            for kind in kinds_of(words, i, text_page):
                candidates[kind].append((number, i))

    passages, used = [], set()

    def add(kind, wanted):
        rng.shuffle(candidates[kind])
        for number, i in candidates[kind]:
            if wanted == 0:
                return
            if (number, i) in used:
                continue
            _, text_page, words = opened[number]
            made = passage(words, i, rng, text_page)
            if made:
                used.add((number, i))
                passages.append({"page": number, "kind": kind, **made})
                wanted -= 1

    for kind in KINDS:
        add(kind, PER_KIND)
    # A book short of one kind makes up the number with ordinary passages.
    add("plain", PER_KIND * len(KINDS) - len(passages))

    for number in sorted({p["page"] for p in passages}):
        page, text_page, words = opened[number]
        pages[str(number)] = {
            "cropBox": list(page.get_cropbox()),
            "rotation": page.get_rotation(),
            "text": read_text(text_page, 0, raw.FPDFText_CountChars(text_page)),
            "words": [{"text": w["chars"], "boxes": w["boxes"]} for w in words],
        }
    return {"file": path.name, "pages": pages, "passages": passages}


def main():
    folder, out = Path(sys.argv[1]), Path(sys.argv[2])
    books = []
    for path in sorted(folder.glob("*.pdf")):
        # Seeded by name, so a second run asks for the same passages.
        book = dump_book(path, random.Random(path.name))
        print(f"PDFium: {path.name}: {len(book['passages'])} passages")
        books.append(book)
    out.write_text(json.dumps({"kinds": KINDS, "books": books}, ensure_ascii=False))


if __name__ == "__main__":
    main()
