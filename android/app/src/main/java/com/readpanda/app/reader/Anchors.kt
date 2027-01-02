package com.readpanda.app.reader

/** A rectangle in the PDF's own units, measured up from the bottom left of the unrotated page. */
data class PageRect(val left: Double, val bottom: Double, val right: Double, val top: Double) {
  val width get() = right - left
  val height get() = top - bottom
  val middle get() = (bottom + top) / 2

  fun union(other: PageRect) =
      PageRect(
          minOf(left, other.left), minOf(bottom, other.bottom),
          maxOf(right, other.right), maxOf(top, other.top))
}

/**
 * One line of a saved passage, as fractions of the page's crop box from its bottom left. Both apps
 * save these, so they hold for any screen, zoom or rotation.
 */
data class SavedRect(val x: Double, val y: Double, val w: Double, val h: Double)

/**
 * A page's words and where they are. [box] gives the full line height of the character at a place in
 * [text], or null if it isn't drawn; the two must count characters the same way.
 */
class PageText(val text: String, val crop: PageRect, val box: (Int) -> PageRect?) {
  val loose by lazy { PassageText.Loose(text) }
}

/** Turns passages into places on the page, and back. */
object Anchors {
  /** One rectangle per line of the characters in [range]. */
  fun lines(range: IntRange, page: PageText): List<PageRect> {
    val lines = ArrayList<PageRect>()
    var previous: PageRect? = null
    for (box in range.asSequence().mapNotNull(page.box)) {
      val line = lines.lastOrNull()
      // A step back to the left is a new line even at the same height, beside a large first letter.
      if (line != null && box.middle in line.bottom..line.top && box.left >= previous!!.left - 1) {
        lines[lines.lastIndex] = line.union(box)
      } else {
        lines.add(box)
      }
      previous = box
    }
    return lines
  }

  /** The rectangles to send with a passage the reader selected. */
  fun save(range: IntRange, page: PageText): List<SavedRect> =
      if (page.crop.width <= 0 || page.crop.height <= 0) emptyList()
      else lines(range, page).map { toSaved(it, page.crop) }

  /**
   * Where a saved passage is on the page: the same words, or the saved place if they aren't there.
   * When the words appear more than once, the ones nearest the saved place.
   */
  fun locate(passage: String, saved: List<SavedRect>, page: PageText): List<PageRect> {
    val fallback = saved.map { toPage(it, page.crop) }
    val found = PassageText.find(passage, page.loose).map { lines(it, page) }.filter { it.isNotEmpty() }
    val start = fallback.firstOrNull() ?: return found.firstOrNull().orEmpty()
    return found.minByOrNull { distance(it.first(), start) } ?: fallback
  }

  fun toSaved(rect: PageRect, crop: PageRect) =
      SavedRect(
          x = (rect.left - crop.left) / crop.width,
          y = (rect.bottom - crop.bottom) / crop.height,
          w = rect.width / crop.width,
          h = rect.height / crop.height)

  fun toPage(saved: SavedRect, crop: PageRect): PageRect {
    val left = crop.left + saved.x * crop.width
    val bottom = crop.bottom + saved.y * crop.height
    return PageRect(left, bottom, left + saved.w * crop.width, bottom + saved.h * crop.height)
  }

  /**
   * Where a rectangle shows on the page as drawn, as fractions from its top left. [quarterTurns] is
   * the PDF's own rotation, clockwise.
   */
  fun toShown(rect: PageRect, crop: PageRect, quarterTurns: Int): SavedRect {
    val (x, y, w, h) = toSaved(rect, crop)
    val down = 1 - y - h
    return when (quarterTurns.mod(4)) {
      1 -> SavedRect(1 - down - h, x, h, w)
      2 -> SavedRect(1 - x - w, 1 - down - h, w, h)
      3 -> SavedRect(down, 1 - x - w, h, w)
      else -> SavedRect(x, down, w, h)
    }
  }

  private fun distance(a: PageRect, b: PageRect) = Math.hypot(a.left - b.left, a.middle - b.middle)
}
