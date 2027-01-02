"""Cuts the two dumps down to what the Android unit tests need.

    fixture.py <pdfium.json> <pdfkit.json> <out.json> [words around]

Each passage keeps a few words either side, to be looked up in, and the boxes
of its own words. The full pages stay out of git with the other results.
"""
import json
import sys

from compare import word_spans

AROUND = 12


def rounded(numbers, places):
    return [round(n, places) for n in numbers]


def main():
    android, iphone = (json.load(open(path, encoding="utf-8")) for path in sys.argv[1:3])
    around = int(sys.argv[4]) if len(sys.argv) > 4 else AROUND
    out = []
    for a_book, i_book in zip(android["books"], iphone["books"]):
        for a, i in zip(a_book["passages"], i_book["passages"]):
            page = a_book["pages"][str(a["page"])]
            spans = word_spans(page["text"])
            first, last = max(0, a["firstWord"] - around), min(len(spans) - 1, a["lastWord"] + around)
            start = spans[first][0]
            words = []
            for w in range(a["firstWord"], a["lastWord"] + 1):
                boxes = [rounded(box, 2) for box in page["words"][w]["boxes"]]
                words.append([spans[w][0] - start, spans[w][1] - start, *boxes])
            out.append({
                "where": f"{a_book['file']} p.{a['page'] + 1} ({a['kind']})",
                "page": a["page"],
                "crop": page["cropBox"],
                "text": page["text"][start:spans[last][1]],
                "words": words,
                "iphone": {"text": i["text"], "bounds": [rounded(b, 5) for b in i["bounds"]]},
            })
    with open(sys.argv[3], "w", encoding="utf-8") as file:
        file.write("[\n" + ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in out) + "\n]\n")


if __name__ == "__main__":
    main()
