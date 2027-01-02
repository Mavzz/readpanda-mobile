package com.readpanda.app.reader

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.os.ParcelFileDescriptor
import io.legere.pdfiumandroid.PdfDocument
import io.legere.pdfiumandroid.PdfPage
import io.legere.pdfiumandroid.PdfiumCore
import java.io.Closeable
import java.io.File
import java.io.IOException

/** A page drawn to fit, with its words and where they are. */
class ReaderPage(val number: Int, val image: Bitmap, val text: PageText, val quarterTurns: Int)

/** An open book. PDFium isn't thread-safe, so use and close it on one thread. */
class PdfDocumentHost(context: Context, file: File) : Closeable {
  private val document: PdfDocument =
      PdfiumCore(context).newDocument(ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY))

  val pageCount: Int = document.getPageCount()

  /** Draws a page as large as fits in [width] by [height]. */
  fun read(number: Int, width: Int, height: Int): ReaderPage {
    val page = document.openPage(number) ?: throw IOException("Couldn't open page $number")
    return page.use {
      // As shown: cropped, and turned if the PDF says so.
      val pageWidth = it.getPageWidthPoint().coerceAtLeast(1)
      val pageHeight = it.getPageHeightPoint().coerceAtLeast(1)
      val scale = minOf(width.toFloat() / pageWidth, height.toFloat() / pageHeight)
      val image =
          Bitmap.createBitmap(
              (pageWidth * scale).toInt().coerceAtLeast(1),
              (pageHeight * scale).toInt().coerceAtLeast(1),
              Bitmap.Config.ARGB_8888)
      image.eraseColor(Color.WHITE)
      it.renderPageBitmap(image, 0, 0, image.width, image.height, renderAnnot = true)
      ReaderPage(number, image, words(it), it.getPageRotation())
    }
  }

  private fun words(page: PdfPage): PageText {
    // Top and bottom come back swapped. The crop box call gives nothing for a PDF that doesn't set one.
    val box = page.getPageBoundingBox()
    val crop =
        PageRect(
            box.left.toDouble(), minOf(box.top, box.bottom).toDouble(),
            box.right.toDouble(), maxOf(box.top, box.bottom).toDouble())
    return page.openTextPage().use { words ->
      val count = words.textPageCountChars().coerceAtLeast(0)
      val text = if (count == 0) "" else words.textPageGetText(0, count).orEmpty()
      val boxes = PdfiumExtras.lineBoxes(words.pagePtr, count)
      PageText(text, crop) { i ->
        if (boxes == null || i >= count) null
        else
            PageRect(
                    boxes[i * 4].toDouble(), boxes[i * 4 + 1].toDouble(),
                    boxes[i * 4 + 2].toDouble(), boxes[i * 4 + 3].toDouble())
                .takeIf { it.width > 0 && it.height > 0 }
      }
    }
  }

  override fun close() = document.close()
}
