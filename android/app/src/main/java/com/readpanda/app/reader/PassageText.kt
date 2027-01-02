package com.readpanda.app.reader

import java.text.BreakIterator
import java.text.Normalizer

/**
 * The words of a passage. iPhone and Android read the same PDF slightly differently; what differs,
 * and why these rules, is in specs/android-reader/spike.md.
 */
object PassageText {
  const val MAX_LENGTH = 1000

  /** PDFium's mark for a hyphen at the end of a line. */
  private const val LINE_END_HYPHEN = '\uFFFE'

  /** Selected text as it's saved: written the way an iPhone writes it, so iPhones find it too. */
  fun clean(text: String): String {
    val trimmed = text.replace("$LINE_END_HYPHEN", "-\n").replace("\r\n", "\n").trim()
    val capped = trimmed.take(MAX_LENGTH)
    // Never half of a character that takes two places, such as an emoji.
    return if (capped.isNotEmpty() && capped.last().isHighSurrogate()) capped.dropLast(1) else capped
  }

  /**
   * Everywhere [passage] appears in [page], as places in [page]. Only decides where a mark is drawn,
   * so it's forgiving: spaces, hyphens, case, joined letters and doubled f's don't count.
   */
  fun find(passage: String, page: String): List<IntRange> = find(passage, Loose(page))

  fun find(passage: String, page: Loose): List<IntRange> {
    val wanted = Loose(passage).letters
    if (wanted.isEmpty()) return emptyList()
    return generateSequence(page.letters.indexOf(wanted)) { page.letters.indexOf(wanted, it + 1) }
        .takeWhile { it >= 0 }
        .map { at -> page.range(at, at + wanted.length - 1) }
        .toList()
  }

  /** The word, or the mark such as a quote, at [place] in a page's text. */
  fun wordAt(place: Int, page: String): IntRange {
    val words = BreakIterator.getWordInstance()
    // A word broken over two lines is still one word.
    words.setText(page.replace(LINE_END_HYPHEN, 'x'))
    val end = words.following(place)
    return words.previous() until end
  }

  /** Text reduced to what [find] compares, remembering where each letter came from. */
  class Loose(text: String) {
    val letters: String
    private val starts = ArrayList<Int>()
    private val ends = ArrayList<Int>()

    init {
      val kept = StringBuilder()
      var lastF = -1
      var inFirstWord = true
      text.forEachIndexed { i, char ->
        for (letter in plain(char)) {
          if (letter.isWhitespace() || isHyphen(letter)) continue
          // PDFium drops an f beside another in some italics, so a run counts as one. A run can
          // cross words, as in "of fish": a passage ending with it stops at the first word's f's,
          // and one starting with it begins at the last word's.
          if (letter == 'f' && kept.endsWith('f')) {
            if (i - lastF > 1) {
              starts[starts.lastIndex] = i
              inFirstWord = false
            } else if (inFirstWord) {
              ends[ends.lastIndex] = i
            }
            lastF = i
            continue
          }
          kept.append(letter)
          starts.add(i)
          ends.add(i)
          if (letter == 'f') {
            lastF = i
            inFirstWord = true
          }
        }
      }
      letters = kept.toString()
    }

    fun range(first: Int, last: Int): IntRange = starts[first]..maxOf(ends[last], starts[first])
  }

  /** Lower case, with joined letters such as ﬁ taken apart. */
  private fun plain(char: Char): String =
      if (char.code < 0x80) char.lowercase()
      else Normalizer.normalize(char.toString(), Normalizer.Form.NFKC).lowercase()

  private fun isHyphen(char: Char) =
      char == '-' || char == '\u00AD' || char == '\u2010' || char == '\u2011' || char == LINE_END_HYPHEN
}
