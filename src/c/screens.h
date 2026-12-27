#pragma once
#include <pebble.h>

// Keeps track of the app's screens, so they can all be closed at once.

Window *screen_create(WindowHandlers handlers);
void screens_close_except(Window *keep);
