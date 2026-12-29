//
//  Reads the passages pdfium_dump.py picked, with PDFKit, the way the iPhone
//  reader does. The text and rectangles come from the same calls as
//  commentOnSelection() and normalizedBounds(for:) in ios/RNPdfViewer.swift:
//  keep them in step, or this stops testing what iPhones send.
//
//      pdfkit_dump <books folder> <pdfium.json> <out.json>
//

import Foundation
import PDFKit

typealias JSON = [String: Any]

let maxAnchorLength = 1000

func box(_ r: CGRect) -> [Double] {
    [Double(r.minX), Double(r.minY), Double(r.maxX), Double(r.maxY)]
}

func point(_ raw: Any?) -> CGPoint {
    let numbers = raw as? [Double] ?? [0, 0]
    return CGPoint(x: numbers[0], y: numbers[1])
}

func read(_ passage: JSON, on page: PDFPage) -> JSON {
    guard let selection = page.selection(from: point(passage["from"]), to: point(passage["to"])) else {
        return ["text": "", "bounds": [[Double]]()]
    }
    let text = (selection.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    let crop = page.bounds(for: .cropBox)
    var bounds: [[Double]] = []
    for line in selection.selectionsByLine() where crop.width > 0 && crop.height > 0 {
        let r = line.bounds(for: page)
        bounds.append([
            Double((r.origin.x - crop.origin.x) / crop.width),
            Double((r.origin.y - crop.origin.y) / crop.height),
            Double(r.width / crop.width),
            Double(r.height / crop.height),
        ])
    }
    return ["text": String(text.prefix(maxAnchorLength)), "bounds": bounds]
}

/// The page's own text and where each word of it sits, so compare.py can work
/// out what an iPhone would draw for any text without another run on a Mac.
/// Offsets are UTF-16, as NSString counts them.
func words(of page: PDFPage) -> JSON {
    let text = (page.string ?? "") as NSString
    let spaces = CharacterSet.whitespacesAndNewlines
    var found: [JSON] = []
    var start = 0
    while start < text.length {
        let gap = text.rangeOfCharacter(from: spaces, options: [], range: NSRange(location: start, length: text.length - start))
        let end = gap.location == NSNotFound ? text.length : gap.location
        if end > start {
            let range = NSRange(location: start, length: end - start)
            let lines = page.selection(for: range)?.selectionsByLine().map { box($0.bounds(for: page)) } ?? []
            found.append(["start": start, "end": end, "boxes": lines])
        }
        start = gap.location == NSNotFound ? text.length : gap.location + max(1, gap.length)
    }
    return ["cropBox": box(page.bounds(for: .cropBox)), "text": text as String, "words": found]
}

let arguments = CommandLine.arguments
guard arguments.count == 4,
    let data = FileManager.default.contents(atPath: arguments[2]),
    let input = try JSONSerialization.jsonObject(with: data) as? JSON,
    let books = input["books"] as? [JSON]
else {
    print("usage: pdfkit_dump <books folder> <pdfium.json> <out.json>")
    exit(1)
}

var output: [JSON] = []
for book in books {
    let file = book["file"] as? String ?? ""
    let url = URL(fileURLWithPath: arguments[1]).appendingPathComponent(file)
    guard let document = PDFDocument(url: url) else {
        print("PDFKit couldn't open \(file)")
        exit(1)
    }
    var pages: JSON = [:]
    var passages: [JSON] = []
    for passage in book["passages"] as? [JSON] ?? [] {
        let number = passage["page"] as? Int ?? 0
        guard let page = document.page(at: number) else {
            print("PDFKit has no page \(number) in \(file)")
            exit(1)
        }
        passages.append(read(passage, on: page))
        if pages["\(number)"] == nil {
            pages["\(number)"] = words(of: page)
        }
    }
    print("PDFKit: \(file): \(passages.count) passages")
    output.append(["file": file, "pages": pages, "passages": passages])
}
try JSONSerialization.data(withJSONObject: ["books": output]).write(to: URL(fileURLWithPath: arguments[3]))
