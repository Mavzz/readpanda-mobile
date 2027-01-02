package com.readpanda.app.reader

import org.json.JSONArray
import org.json.JSONObject

/**
 * The passages of the desktop comparison: the same words read by PDFium and by an iPhone's PDFKit
 * (specs/android-reader/spike.md). Made by scripts/anchor-parity/fixture.py.
 */
class Passage(
    val where: String,
    /** The passage as PDFium reads it, with some of the page around it. */
    val page: PageText,
    val selected: IntRange,
    val words: List<Word>,
    val iphoneText: String,
    val iphoneBounds: List<SavedRect>,
) {
  class Word(val range: IntRange, val boxes: List<PageRect>)

  val androidText get() = page.text.substring(selected)

  /** The passage's words under [rects], to compare places across two engines' line heights. */
  fun covered(rects: List<PageRect>): Set<PageRect> =
      words.flatMap { it.boxes }.filter { box ->
        val x = (box.left + box.right) / 2
        rects.any { x in it.left..it.right && box.middle in it.bottom..it.top }
      }.toSet()

  val allWords get() = words.flatMap { it.boxes }.toSet()
}

val passages: List<Passage> by lazy {
  val json = Passage::class.java.getResource("/passages.json")!!.readText()
  val all = JSONArray(json)
  List(all.length()) { read(all.getJSONObject(it)) }
}

private fun JSONArray.arrays() = List(length()) { opt(it) as? JSONArray }.filterNotNull()

private fun read(json: JSONObject): Passage {
  val text = json.getString("text")
  val words = json.getJSONArray("words").arrays().map {
    Passage.Word(it.getInt(0) until it.getInt(1), it.arrays().map(::rect))
  }
  // Only whole words were measured, so each character takes its word's box. A word broken over two
  // lines changes box after its hyphen.
  val boxes = HashMap<Int, PageRect>()
  for (word in words) {
    val hyphen = word.range.firstOrNull { text[it] in "-\u00AD\u2010\uFFFE" } ?: word.range.last
    for (i in word.range) boxes[i] = if (i <= hyphen) word.boxes.first() else word.boxes.last()
  }
  val iphone = json.getJSONObject("iphone")
  return Passage(
      where = json.getString("where"),
      page = PageText(text, rect(json.getJSONArray("crop"))) { boxes[it] },
      selected = words.first().range.first..words.last().range.last,
      words = words,
      iphoneText = iphone.getString("text"),
      iphoneBounds = iphone.getJSONArray("bounds").arrays().map {
        SavedRect(it.getDouble(0), it.getDouble(1), it.getDouble(2), it.getDouble(3))
      })
}

private fun rect(json: JSONArray) =
    PageRect(json.getDouble(0), json.getDouble(1), json.getDouble(2), json.getDouble(3))
