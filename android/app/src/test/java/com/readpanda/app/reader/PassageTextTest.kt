package com.readpanda.app.reader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PassageTextTest {
  private fun found(passage: String, page: String) =
      PassageText.find(passage, page).map { page.substring(it) }

  @Test
  fun `cleans text to what an iPhone writes`() {
    assertEquals("flickering fire-\nlight. In", PassageText.clean(" flickering fire\uFFFElight. In\r\n"))
    assertEquals("one\ntwo", PassageText.clean("one\r\ntwo"))
    assertEquals("", PassageText.clean(" \r\n "))
  }

  @Test
  fun `caps saved text without splitting a character`() {
    assertEquals(1000, PassageText.clean("a".repeat(1200)).length)
    assertEquals("a".repeat(999), PassageText.clean("a".repeat(999) + "\uD83D\uDC3C"))
  }

  // What the server compares, from internal/anchor/key.go in the readpanda repo.
  private fun serverText(text: String) =
      text.lowercase()
          .filterNot { it.isWhitespace() || it in "-\u00AD\u2010\u2011\uFFFE" }
          .replace(Regex("f+"), "f")

  @Test
  fun `every compared passage joins the iPhone's thread`() {
    assertEquals(240, passages.size)
    val split = passages.filter { serverText(PassageText.clean(it.androidText)) != serverText(it.iphoneText) }
    assertEquals(emptyList<String>(), split.map { it.where })
  }

  @Test
  fun `finds every iPhone passage on the same words`() {
    val missed = passages.filter { it.selected !in PassageText.find(it.iphoneText, it.page.text).map { range -> it.wholeWords(range) } }
    assertEquals(emptyList<String>(), missed.map { "${it.where}: ${it.iphoneText}" })
  }

  /** A hyphen at either end isn't compared, so it isn't found either. */
  private fun Passage.wholeWords(range: IntRange): IntRange {
    val touched = words.filter { it.range.first <= range.last && it.range.last >= range.first }
    return touched.first().range.first..touched.last().range.last
  }

  @Test
  fun `finds text despite spaces, hyphens, case and joined letters`() {
    assertEquals(listOf("him.”\r\n“Is"), found("HIM.\n”\n“Is", "see him.”\r\n“Is it?"))
    assertEquals(listOf("fire\uFFFElight"), found("fire-\nlight", "the fire\uFFFElight in"))
    assertEquals(listOf("o\uFB03ce"), found("office", "the o\uFB03ce door"))
    assertEquals(listOf("Chif res"), found("Chiffres", "des Chif res,"))
  }

  @Test
  fun `a run of f's keeps to its own words`() {
    assertEquals(listOf("fish"), found("fish", "plenty of fish"))
    assertEquals(listOf("of"), found("of", "plenty of fish"))
    assertEquals(listOf("staff"), found("staff", "the staff found"))
    assertEquals(listOf("found"), found("found", "the staff found"))
    assertEquals(listOf("of fish"), found("of fish", "plenty of fish"))
    assertEquals(listOf("sta\uFB00"), found("staff", "the sta\uFB00 left"))
  }

  // Android's own word rules also keep "I’ve" whole and split at a dash. Java's here don't.
  @Test
  fun `picks whole words, and marks on their own`() {
    val page = "I saw him. A fire\uFFFElight burned"
    fun at(text: String) = page.substring(PassageText.wordAt(page.indexOf(text), page))
    assertEquals("him", at("im"))
    assertEquals(".", at("."))
    assertEquals("fire\uFFFElight", at("light"))
    assertEquals("burned", at("burned"))
  }

  @Test
  fun `finds every copy, and nothing for nothing`() {
    assertEquals(3, PassageText.find("the", "The cat, the dog, the hat").size)
    assertTrue(PassageText.find("-", "a - b").isEmpty())
    assertTrue(PassageText.find("gone", "not here").isEmpty())
    assertTrue(PassageText.find("gone", "").isEmpty())
  }
}
