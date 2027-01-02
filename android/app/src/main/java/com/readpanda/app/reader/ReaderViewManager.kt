package com.readpanda.app.reader

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event

/** The Android book reader: a rough one for now, see [ReaderPageView]. */
class ReaderViewManager : SimpleViewManager<ReaderPageView>() {

  // The name iOS registers in RNPdfViewer.m.
  override fun getName(): String = "RNPdfViewer"

  override fun createViewInstance(context: ThemedReactContext): ReaderPageView {
    val view = ReaderPageView(context)
    view.listener =
        object : ReaderPageView.Listener {
          override fun onLoaded(pages: Int, fileHash: String) =
              send(view, "onLoadComplete") {
                putInt("totalPages", pages)
                putString("fileHash", fileHash)
              }

          override fun onFailed(message: String) = send(view, "onError") { putString("message", message) }

          override fun onThreadOpened(key: String) = send(view, "onThreadOpened") { putString("anchorKey", key) }

          override fun onPassage(page: Int, text: String, lines: List<SavedRect>, fileHash: String) =
              send(view, "onCommentPassage") {
                putInt("page", page)
                putString("anchorText", text)
                putArray("bounds", Arguments.createArray().apply { lines.forEach { pushMap(it.toMap()) } })
                putString("fileHash", fileHash)
              }
        }
    return view
  }

  override fun onDropViewInstance(view: ReaderPageView) {
    super.onDropViewInstance(view)
    view.close()
  }

  @ReactProp(name = "url") fun setUrl(view: ReaderPageView, url: String?) = view.open(url.orEmpty())

  @ReactProp(name = "page") fun setPage(view: ReaderPageView, page: Int) = view.show(page)

  @ReactProp(name = "selecting", defaultBoolean = true)
  fun setSelecting(view: ReaderPageView, selecting: Boolean) {
    if (!selecting) view.clearSelection()
  }

  @ReactProp(name = "threads")
  fun setThreads(view: ReaderPageView, threads: ReadableArray?) {
    view.setMarks(
        (0 until (threads?.size() ?: 0)).mapNotNull { threads?.getMap(it) }.map {
          ReaderMark(
              key = it.getString("anchorKey").orEmpty(),
              page = it.getInt("page"),
              passage = it.getString("anchorText").orEmpty(),
              saved = savedRects(it.getArray("bounds")),
              unread = it.getInt("unreadCount") > 0,
              fileHash = it.getString("fileHash").orEmpty())
        })
  }

  private fun savedRects(bounds: ReadableArray?) =
      (0 until (bounds?.size() ?: 0)).mapNotNull { bounds?.getMap(it) }.map {
        SavedRect(it.getDouble("x"), it.getDouble("y"), it.getDouble("w"), it.getDouble("h"))
      }

  private fun SavedRect.toMap() =
      Arguments.createMap().also {
        it.putDouble("x", x)
        it.putDouble("y", y)
        it.putDouble("w", w)
        it.putDouble("h", h)
      }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
      listOf("onLoadComplete", "onError", "onThreadOpened", "onCommentPassage")
          .associate { native(it) to mapOf("registrationName" to it) }

  private fun native(name: String) = "top" + name.removePrefix("on")

  private fun send(view: ReaderPageView, name: String, fill: WritableMap.() -> Unit) {
    val context = view.context as ReactContext
    val surface = UIManagerHelper.getSurfaceId(view)
    UIManagerHelper.getEventDispatcherForReactTag(context, view.id)
        ?.dispatchEvent(ReaderEvent(surface, view.id, native(name), Arguments.createMap().apply(fill)))
  }

  private class ReaderEvent(surface: Int, view: Int, private val name: String, private val data: WritableMap) :
      Event<ReaderEvent>(surface, view) {
    override fun getEventName() = name

    // Two events in a row, such as two passages, are both wanted.
    override fun canCoalesce() = false

    override fun getEventData() = data
  }
}
