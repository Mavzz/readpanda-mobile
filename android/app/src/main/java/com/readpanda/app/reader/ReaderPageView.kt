package com.readpanda.app.reader

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.View
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.DigestInputStream
import java.security.MessageDigest
import java.util.concurrent.Executors

/** A comment thread, as far as the page is concerned. */
class ReaderMark(
    val key: String,
    val page: Int,
    val passage: String,
    val saved: List<SavedRect>,
    val unread: Boolean,
    val fileHash: String,
)

/**
 * The rough reader for specs/android-reader task 6: one page at a time, its marks, and a long press
 * to pick a passage. It proves passages land where an iPhone puts them; tasks 7 to 13 replace it.
 */
class ReaderPageView(context: Context) : View(context) {
  interface Listener {
    fun onLoaded(pages: Int, fileHash: String)

    fun onFailed(message: String)

    fun onThreadOpened(key: String)

    fun onPassage(page: Int, text: String, lines: List<SavedRect>, fileHash: String)
  }

  var listener: Listener? = null

  private val worker = Executors.newSingleThreadExecutor()
  // Only touched on the worker.
  private var book: PdfDocumentHost? = null

  private var url = ""
  private var fileHash = ""
  private var wantedPage = 0
  private var marks = emptyList<ReaderMark>()
  private var page: ReaderPage? = null
  private var shownMarks = emptyList<Pair<ReaderMark, List<RectF>>>()
  /** Where each drawn character is in the view, by its place in the page's text. */
  private var letters = emptyList<Pair<Int, RectF>>()
  private var selectionStart: IntRange? = null
  private var selection: IntRange? = null
  private var closed = false

  private val tint = Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.MULTIPLY) }

  fun open(address: String) {
    if (address.isEmpty() || address == url) return
    url = address
    val cache = context.cacheDir
    onWorker {
      book?.close()
      book = null
      val file = File(cache, "trial-reader.pdf")
      val hash = download(address, file)
      val opened = PdfDocumentHost(context, file)
      book = opened
      post {
        if (closed || address != url) return@post
        fileHash = hash
        listener?.onLoaded(opened.pageCount, hash)
        load()
      }
    }
  }

  fun show(number: Int) {
    if (number == wantedPage) return
    wantedPage = number
    load()
  }

  fun setMarks(all: List<ReaderMark>) {
    marks = all
    placeMarks()
  }

  fun clearSelection() {
    selection = null
    invalidate()
  }

  fun close() {
    closed = true
    worker.execute {
      book?.close()
      book = null
    }
    worker.shutdown()
  }

  private fun onWorker(work: () -> Unit) {
    if (closed) return
    worker.execute {
      try {
        work()
      } catch (e: Exception) {
        post { if (!closed) listener?.onFailed(e.message ?: e.javaClass.simpleName) }
      }
    }
  }

  private fun download(address: String, to: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val connection = URL(address).openConnection() as HttpURLConnection
    try {
      if (connection.responseCode != 200) throw java.io.IOException("The book answered ${connection.responseCode}")
      DigestInputStream(connection.inputStream, digest).use { from -> to.outputStream().use { from.copyTo(it) } }
    } finally {
      connection.disconnect()
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun load() {
    val (number, w, h) = Triple(wantedPage, width, height)
    if (w == 0 || h == 0) return
    onWorker {
      val read = book?.takeIf { number in 0 until it.pageCount }?.read(number, w, h) ?: return@onWorker
      post {
        if (closed || number != wantedPage || w != width || h != height) return@post
        // Kept when the same page is redrawn at a new size, as when the keyboard opens.
        if (page?.number != number) selection = null
        page = read
        letters =
            read.text.text.indices
                .filterNot { read.text.text[it].isWhitespace() }
                .mapNotNull { i -> read.text.box(i)?.let { i to onScreen(it, read) } }
        placeMarks()
      }
    }
  }

  private fun placeMarks() {
    val shown = page ?: return
    shownMarks =
        marks
            // Two PDFs can share a book. A mark from another one would land on the wrong words.
            .filter { it.page == shown.number && (it.fileHash.isEmpty() || it.fileHash == fileHash) }
            .map { mark -> mark to Anchors.locate(mark.passage, mark.saved, shown.text).map { onScreen(it, shown) } }
    invalidate()
  }

  private fun onScreen(rect: PageRect, page: ReaderPage): RectF {
    val (x, y, w, h) = Anchors.toShown(rect, page.text.crop, page.quarterTurns)
    val (left, top) = corner(page)
    return RectF(
        (left + x * page.image.width).toFloat(), (top + y * page.image.height).toFloat(),
        (left + (x + w) * page.image.width).toFloat(), (top + (y + h) * page.image.height).toFloat())
  }

  private fun corner(page: ReaderPage) =
      Pair((width - page.image.width) / 2f, (height - page.image.height) / 2f)

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) = load()

  override fun onDraw(canvas: Canvas) {
    val page = page ?: return
    val (left, top) = corner(page)
    canvas.drawBitmap(page.image, left, top, null)
    for ((mark, lines) in shownMarks) tint(canvas, lines, COMMENT, if (mark.unread) 0.55f else 0.35f)
    selection?.let { range ->
      tint(canvas, Anchors.lines(range, page.text).map { onScreen(it, page) }, SELECTION, 0.5f)
    }
  }

  /** Darkens the paper and leaves the ink, like a marker pen. */
  private fun tint(canvas: Canvas, lines: List<RectF>, color: Int, strength: Float) {
    fun mixed(part: Int) = (255 - (255 - part) * strength).toInt()
    tint.color = Color.rgb(mixed(Color.red(color)), mixed(Color.green(color)), mixed(Color.blue(color)))
    lines.forEach { canvas.drawRect(it, tint) }
  }

  private val gestures =
      GestureDetector(
          context,
          object : GestureDetector.SimpleOnGestureListener() {
            override fun onDown(e: MotionEvent) = true

            override fun onSingleTapUp(e: MotionEvent): Boolean {
              val hit = shownMarks.lastOrNull { (_, lines) -> lines.any { it.contains(e.x, e.y) } }
              if (hit != null) listener?.onThreadOpened(hit.first.key)
              return true
            }

            override fun onLongPress(e: MotionEvent) {
              selectionStart = wordAt(e.x, e.y) ?: return
              selection = selectionStart
              // The finger is picking words now, whatever the screen round the page does with a drag.
              parent?.requestDisallowInterceptTouchEvent(true)
              invalidate()
            }
          })

  @Suppress("ClickableViewAccessibility") // TalkBack comes with the real reader, in task 17.
  override fun onTouchEvent(event: MotionEvent): Boolean {
    gestures.onTouchEvent(event)
    val start = selectionStart ?: return true
    when (event.actionMasked) {
      MotionEvent.ACTION_MOVE -> {
        val word = wordAt(event.x, event.y) ?: return true
        selection = minOf(start.first, word.first)..maxOf(start.last, word.last)
        invalidate()
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        selectionStart = null
        report()
      }
    }
    return true
  }

  private fun report() {
    val page = page ?: return
    val range = selection ?: return
    val passage = PassageText.clean(page.text.text.substring(range))
    listener?.onPassage(page.number, passage, Anchors.save(range, page.text), fileHash)
  }

  private fun wordAt(x: Float, y: Float): IntRange? {
    val page = page ?: return null
    // Lines matter more than distance along one, so a finger past the end of a line stays on it.
    val (place, _) =
        letters.minByOrNull { (_, box) ->
          val across = maxOf(box.left - x, 0f, x - box.right)
          val down = maxOf(box.top - y, 0f, y - box.bottom)
          across + down * 20
        } ?: return null
    return PassageText.wordAt(place, page.text.text)
  }

  private companion object {
    // As in RNPdfViewer.swift. They become DS tokens in task 12.
    val COMMENT = Color.rgb(0x8E, 0xC5, 0xFF)
    val SELECTION = Color.rgb(0x2F, 0x6F, 0xDE)
  }
}
