package com.readpanda.app.reader

/** PDFium functions the library leaves out, in cpp/reader_pdfium.cpp. */
object PdfiumExtras {
  init {
    System.loadLibrary("reader_pdfium")
  }

  external fun lineBoxes(textPage: Long, count: Int): FloatArray?
}
