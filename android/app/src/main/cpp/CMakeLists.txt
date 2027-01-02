cmake_minimum_required(VERSION 3.13)
project(appmodules)
# React Native builds its own native code from this same file. A .cpp beside it would
# replace React Native's startup code, so the reader's has a folder of its own.
include(${REACT_ANDROID_DIR}/cmake-utils/ReactNative-application.cmake)

add_library(reader_pdfium SHARED ${CMAKE_CURRENT_SOURCE_DIR}/reader/reader_pdfium.cpp)
# Phones with 16 KB memory pages won't load it otherwise.
target_link_options(reader_pdfium PRIVATE -Wl,-z,max-page-size=16384)
