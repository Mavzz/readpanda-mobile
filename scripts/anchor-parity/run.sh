#!/bin/sh
# Compares how iPhone (PDFKit) and Android (PDFium) read the same passages
# (specs/android-reader R1). Needs a Mac, for PDFKit, with the Xcode command
# line tools.
#
#   1. Put at least 5 ReadPanda PDFs in scripts/anchor-parity/books/
#   2. sh scripts/anchor-parity/run.sh
#
# Everything lands in scripts/anchor-parity/out/. Neither folder is committed:
# the books aren't ours to publish, and the results quote them.
set -e
cd "$(dirname "$0")"

if [ "$(uname)" != "Darwin" ]; then
  echo "PDFKit only exists on a Mac, so this has to run on one." >&2
  exit 1
fi
if ! ls books/*.pdf >/dev/null 2>&1; then
  echo "No PDFs in $(pwd)/books. Put at least 5 there first." >&2
  exit 1
fi

[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install --quiet --disable-pip-version-check "pypdfium2>=5,<6"
mkdir -p out

.venv/bin/python pdfium_dump.py books out/pdfium.json
swiftc -O pdfkit_dump.swift -o out/pdfkit_dump
./out/pdfkit_dump books out/pdfium.json out/pdfkit.json
.venv/bin/python compare.py out/pdfium.json out/pdfkit.json | tee out/report.txt
