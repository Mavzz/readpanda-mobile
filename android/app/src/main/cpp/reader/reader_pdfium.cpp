// What the reader needs from PDFium that the pdfiumandroid library leaves out.
// The library has already loaded libpdfium.so, and hands over its pointers.

#include <dlfcn.h>
#include <jni.h>

#include <vector>

namespace {

// FS_RECTF in PDFium's fpdfview.h.
struct Rect {
  float left, top, right, bottom;
};

template <typename Function>
Function find(const char* name) {
  static void* pdfium = dlopen("libpdfium.so", RTLD_NOW);
  return pdfium ? reinterpret_cast<Function>(dlsym(pdfium, name)) : nullptr;
}

}  // namespace

// Left, bottom, right and top of each character's full line height; all zero
// for one that isn't drawn. Null if PDFium can't be reached.
extern "C" JNIEXPORT jfloatArray JNICALL
Java_com_readpanda_app_reader_PdfiumExtras_lineBoxes(JNIEnv* env, jobject, jlong textPage, jint count) {
  static auto looseBox = find<int (*)(void*, int, Rect*)>("FPDFText_GetLooseCharBox");
  if (!looseBox) return nullptr;
  std::vector<float> boxes(count * 4, 0.0f);
  for (int i = 0; i < count; i++) {
    Rect box;
    if (!looseBox(reinterpret_cast<void*>(textPage), i, &box)) continue;
    boxes[i * 4] = box.left;
    boxes[i * 4 + 1] = box.bottom;
    boxes[i * 4 + 2] = box.right;
    boxes[i * 4 + 3] = box.top;
  }
  jfloatArray result = env->NewFloatArray(count * 4);
  if (result) env->SetFloatArrayRegion(result, 0, count * 4, boxes.data());
  return result;
}
