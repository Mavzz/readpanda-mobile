package com.readpanda.app.reader

import org.junit.Assert.assertEquals
import org.junit.Test

class AnchorsTest {
  private val crop = PageRect(0.0, 0.0, 400.0, 600.0)

  /** A page of fixed-width text: 10 wide and 12 high, lines 20 apart, from the top. */
  private fun typed(text: String, crop: PageRect = this.crop): PageText {
    val boxes = ArrayList<PageRect?>()
    var x = crop.left
    var y = crop.top - 20
    for (char in text) {
      if (char == '\n') {
        boxes.add(null)
        x = crop.left
        y -= 20
      } else {
        boxes.add(PageRect(x, y, x + 10, y + 12))
        x += 10
      }
    }
    return PageText(text, crop) { boxes[it] }
  }

  private fun assertRect(expected: SavedRect, actual: SavedRect) {
    val both = listOf(expected.x to actual.x, expected.y to actual.y, expected.w to actual.w, expected.h to actual.h)
    for ((a, b) in both) assertEquals("$expected but was $actual", a, b, 1e-9)
  }

  @Test
  fun `draws every iPhone passage on the same words`() {
    val wrong = passages.filter {
      it.covered(Anchors.locate(it.iphoneText, it.iphoneBounds, it.page)) != it.allWords
    }
    assertEquals(emptyList<String>(), wrong.map { it.where })
  }

  @Test
  fun `the saved place alone covers the same words, both ways`() {
    val fromIphone = passages.filter {
      it.covered(Anchors.locate("\u0000", it.iphoneBounds, it.page)) != it.allWords
    }
    assertEquals(emptyList<String>(), fromIphone.map { it.where })
    val fromAndroid = passages.filter {
      val saved = Anchors.save(it.selected, it.page)
      it.covered(saved.map { line -> Anchors.toPage(line, it.page.crop) }) != it.allWords
    }
    assertEquals(emptyList<String>(), fromAndroid.map { it.where })
  }

  @Test
  fun `one rectangle per line`() {
    val page = typed("one two\nthree")
    assertEquals(
        listOf(PageRect(40.0, 580.0, 70.0, 592.0), PageRect(0.0, 560.0, 50.0, 572.0)),
        Anchors.lines(4..12, page))
  }

  @Test
  fun `a raised note stays on its line, and a large first letter doesn't swallow the next`() {
    val boxes = listOf(
        PageRect(0.0, 100.0, 30.0, 140.0), // large first letter, two lines deep
        PageRect(30.0, 125.0, 40.0, 137.0), PageRect(40.0, 131.0, 44.0, 137.0), // word and note
        PageRect(44.0, 125.0, 54.0, 137.0),
        PageRect(30.0, 105.0, 40.0, 117.0)) // the line below
    val lines = Anchors.lines(0..4, PageText("Abcde", crop) { boxes[it] })
    assertEquals(listOf(PageRect(0.0, 100.0, 54.0, 140.0), boxes[4]), lines)
  }

  @Test
  fun `picks the copy nearest the saved place`() {
    val page = typed("the cat\nthe dog\nthe hat")
    val second = Anchors.save(8..10, page)
    assertEquals(Anchors.lines(8..10, page), Anchors.locate("the", second, page))
    // With no saved place, the first, as on iOS.
    assertEquals(Anchors.lines(0..2, page), Anchors.locate("the", emptyList(), page))
  }

  @Test
  fun `uses the saved place when the words are gone`() {
    val page = typed("new edition")
    assertEquals(
        listOf(PageRect(40.0, 300.0, 200.0, 312.0)),
        Anchors.locate("old words", listOf(SavedRect(0.1, 0.5, 0.4, 0.02)), page))
    assertEquals(emptyList<PageRect>(), Anchors.locate("old words", emptyList(), page))
  }

  @Test
  fun `measures from the crop box, wherever it starts`() {
    val shifted = PageRect(50.0, 30.0, 450.0, 630.0)
    val saved = Anchors.save(0..2, typed("one", shifted)).single()
    assertRect(Anchors.save(0..2, typed("one")).single(), saved)
    val back = Anchors.toPage(saved, shifted)
    assertEquals(50.0, back.left, 1e-9)
    assertEquals(610.0, back.bottom, 1e-9)
    assertEquals(emptyList<SavedRect>(), Anchors.save(0..2, typed("one", PageRect(0.0, 0.0, 0.0, 0.0))))
  }

  @Test
  fun `follows the page's own rotation`() {
    // A mark at the top left of the unrotated page, a quarter wide and a tenth high.
    val mark = PageRect(0.0, 540.0, 100.0, 600.0)
    assertRect(SavedRect(0.0, 0.0, 0.25, 0.1), Anchors.toShown(mark, crop, 0))
    assertRect(SavedRect(0.9, 0.0, 0.1, 0.25), Anchors.toShown(mark, crop, 1)) // top right
    assertRect(SavedRect(0.75, 0.9, 0.25, 0.1), Anchors.toShown(mark, crop, 2)) // bottom right
    assertRect(SavedRect(0.0, 0.75, 0.1, 0.25), Anchors.toShown(mark, crop, 3)) // bottom left
  }
}
