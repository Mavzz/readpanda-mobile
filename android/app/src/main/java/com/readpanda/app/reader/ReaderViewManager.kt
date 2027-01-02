package com.readpanda.app.reader

import android.widget.FrameLayout
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext

/** The Android book reader. Empty until the page view arrives (specs/android-reader, task 6). */
class ReaderViewManager : SimpleViewManager<FrameLayout>() {

  // The name iOS registers in RNPdfViewer.m.
  override fun getName(): String = "RNPdfViewer"

  override fun createViewInstance(context: ThemedReactContext): FrameLayout = FrameLayout(context)
}
