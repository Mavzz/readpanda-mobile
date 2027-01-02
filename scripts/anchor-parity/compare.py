"""Compares the two dumps: same thread, and same place on the page?

    compare.py <pdfium.json> <pdfkit.json>

- Same thread (R1.3): would the server give both texts one anchor_key?
- Same place (R1.2): iPhone's passage looked up on Android, and Android's on
  iPhone, must each cover exactly the words that were picked.

clean() and loose() are the rules PassageText.kt will follow. What clean()
can't fix, and the server rule that does, is in specs/android-reader/spike.md.
"""
import difflib
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter

MAX_ANCHOR = 1000
IGNORED = set("-\u00ad\u2010\u2011\ufffe")


def clean(text):
    """Android's text as it will be saved."""
    # PDFium hides a line-end hyphen in U+FFFE and drops the line break; PDFKit
    # keeps both. Its line breaks are a bare newline.
    return text.replace("\ufffe", "-\n").replace("\r\n", "\n").strip()[:MAX_ANCHOR]


def loose(text):
    """Text for finding a passage, with each character's place in `text`."""
    out, places = [], []
    for i, char in enumerate(text):
        if char.isspace() or char in IGNORED:
            continue
        for part in unicodedata.normalize("NFKC", char).lower():
            # PDFium drops an f beside another in fonts where f overhangs.
            if part == "f" and out and out[-1] == "f":
                continue
            out.append(part)
            places.append(i)
    return "".join(out), places


def folded(text):
    """The server's normalisation, from anchorKey() in the API's comments.go."""
    return " ".join(text.split()).lower()


def anchor_key(page, text):
    normal = folded(text)
    if not normal:
        return f"page:{page}"
    return hashlib.sha256(f"{page}:{normal}".encode()).hexdigest()[:32]


def proposed_key(page, text):
    """The server rule proposed in spike.md: spaces and hyphens don't count,
    nor how many f's are in a row."""
    normal = "".join(c for c in text.lower() if not c.isspace() and c not in IGNORED)
    normal = re.sub("f+", "f", normal)
    if not normal:
        return anchor_key(page, text)
    return hashlib.sha256(f"{page}:{normal}".encode()).hexdigest()[:32]


# Places are compared as sets of word pieces, as PDFium boxes them: the two
# engines' line heights differ, but both must land on the same words.

def pieces(page):
    return [(w, box) for w, word in enumerate(page["words"]) for box in word["boxes"]]


def covered(rects, page):
    found = set()
    for n, (_, box) in enumerate(pieces(page)):
        x, y = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        if any(r[0] <= x <= r[2] and r[1] <= y <= r[3] for r in rects):
            found.add(n)
    return found


def denormalised(bounds, crop):
    width, height = crop[2] - crop[0], crop[3] - crop[1]
    return [
        [crop[0] + x * width, crop[1] + y * height, crop[0] + (x + w) * width, crop[1] + (y + h) * height]
        for x, y, w, h in bounds
    ]


def word_spans(text):
    """(start, end) of each word, split as pdfium_dump.py splits them."""
    spans, start = [], None
    for i, char in enumerate(text + " "):
        if char.isspace() or char == "\0":
            if start is not None:
                spans.append((start, i))
                start = None
        elif start is None:
            start = i
    return spans


def on_android(text, saved, page):
    """Where Android would draw text saved by an iPhone: by its words, the
    match nearest the saved place, or else the saved place itself."""
    haystack, places = loose(page["text"])
    needle, _ = loose(text)
    spans = word_spans(page["text"])
    hits, at = [], haystack.find(needle) if needle else -1
    while at >= 0:
        start, end = places[at], places[at + len(needle) - 1]
        hits.append({w for w, (a, b) in enumerate(spans) if a <= end and b > start})
        at = haystack.find(needle, at + 1)
    if not hits:
        return "saved place", saved
    found = [{n for n, (w, _) in enumerate(pieces(page)) if w in hit} for hit in hits]
    return "words", max(found, key=lambda f: len(f & saved))


def on_iphone(text, saved, page, android_page):
    """Where an iPhone would draw text saved by Android: findSelection() takes
    the first exact match, ignoring case, or else the saved place."""
    # UTF-16 offsets, to line up with the word positions from Swift.
    haystack = page["text"].lower().encode("utf-16-le")
    needle = text.lower().encode("utf-16-le")
    at = haystack.find(needle)
    while at > 0 and at % 2:
        at = haystack.find(needle, at + 1)
    if at < 0 or not needle:
        return "saved place", saved
    start, end = at // 2, (at + len(needle)) // 2
    rects = [box for w in page["words"] if w["start"] < end and w["end"] > start for box in w["boxes"]]
    return "words", covered(rects, android_page)


def readable(text):
    return "".join(c if c.isprintable() and c != "\u00ad" else f"<U+{ord(c):04X}>" for c in text)


def differences(android, iphone):
    a, b = folded(android), folded(iphone)
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op != "equal":
            yield f"Android '{readable(a[a1:a2])}' where iPhone has '{readable(b[b1:b2])}'"


def main():
    android, iphone = (json.load(open(path, encoding="utf-8")) for path in sys.argv[1:3])
    if [b["file"] for b in android["books"]] != [b["file"] for b in iphone["books"]]:
        sys.exit("The two dumps are of different books. Run run.sh again.")

    for book in android["books"]:
        for number, page in book["pages"].items():
            if len(word_spans(page["text"])) != len(page["words"]):
                sys.exit(f"{book['file']} p.{int(number) + 1}: words don't line up with the text, so places can't be trusted.")

    total, kinds, keys, routes, found_diffs = 0, Counter(), Counter(), Counter(), Counter()
    problems = {"thread": [], "Android place": [], "iPhone place": [], "selection": []}
    known, still_split = [], []
    for a_book, i_book in zip(android["books"], iphone["books"]):
        for a, i in zip(a_book["passages"], i_book["passages"]):
            total += 1
            kinds[a["kind"]] += 1
            page = a_book["pages"][str(a["page"])]
            i_page = i_book["pages"][str(a["page"])]
            where = f"{a_book['file']} p.{a['page'] + 1} ({a['kind']})"
            text = clean(a["text"])
            wanted = {n for n, (w, _) in enumerate(pieces(page)) if a["firstWord"] <= w <= a["lastWord"]}
            saved = covered(denormalised(i["bounds"], i_page["cropBox"]), page)

            # If PDFKit selected other words, the texts can't be compared.
            if saved != wanted:
                problems["selection"].append(f"{where}: iPhone selected '{readable(i['text'])}', wanted '{readable(text)}'")

            if anchor_key(a["page"], text) == anchor_key(a["page"], i["text"]):
                keys[a["kind"]] += 1
            else:
                found_diffs.update(differences(text, i["text"]))
                problems["thread"].append(f"{where}\n      Android: {readable(text)}\n      iPhone:  {readable(i['text'])}")

            if proposed_key(a["page"], text) != proposed_key(a["page"], i["text"]):
                still_split.append(f"{where}\n      Android: {readable(text)}\n      iPhone:  {readable(i['text'])}")

            how, place = on_android(i["text"], saved, page)
            routes[f"Android, by {how}"] += 1
            if place != wanted:
                problems["Android place"].append(f"{where}, by {how}: {readable(i['text'])}")

            how, place = on_iphone(text, wanted, i_page, page)
            routes[f"iPhone, by {how}"] += 1
            if place != wanted:
                # Words repeated on a page: an iPhone draws its own comment on
                # the first of them too, so this isn't the engines disagreeing.
                _, own = on_iphone(i["text"], saved, i_page, page)
                line = f"{where}, by {how}: {readable(text)}"
                (known if own == place else problems["iPhone place"]).append(line)

    def score(name):
        return f"{total - len(problems[name])}/{total}"

    print(f"\n{total} passages from {len(android['books'])} books")
    print(f"  Same words selected by both: {score('selection')}")
    print(f"  Same thread (R1.3):          {score('thread')}")
    print(f"  Same thread, proposed rule:  {total - len(still_split)}/{total}")
    print(f"  iPhone's place on Android:   {score('Android place')}")
    print(f"  Android's place on iPhone:   {score('iPhone place')}")
    print("\nHow marks were placed")
    for name, count in sorted(routes.items()):
        print(f"  {name}: {count}")
    print("\nSame thread, by kind of passage")
    for kind in android["kinds"]:
        print(f"  {kind}: {keys[kind]}/{kinds[kind]}" if kinds[kind] else f"  {kind}: none in these books")
    if found_diffs:
        print("\nWhat differs in the text")
        for line, count in found_diffs.most_common(40):
            print(f"  {count}× {line}")
    for name, lines in problems.items():
        if lines:
            print(f"\nProblems: {name} ({len(lines)})")
            for line in lines:
                print(f"  - {line}")
    if still_split:
        print(f"\nStill two threads under the proposed rule ({len(still_split)})")
        for line in still_split:
            print(f"  - {line}")
    if known:
        print(f"\niPhone also misplaces its own copy of these, so not counted ({len(known)})")
        for line in known:
            print(f"  - {line}")

    enough = total >= 200 and len(android["books"]) >= 5
    if not enough:
        print("\nNot enough yet: R1.1 asks for 200 passages from 5 books.")
    passed = enough and not any(problems.values())
    print(f"\n{'PASS' if passed else 'NOT YET'}")


if __name__ == "__main__":
    main()
