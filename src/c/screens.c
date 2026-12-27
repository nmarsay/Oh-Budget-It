#include "screens.h"

#define MAX_SCREENS 12
static Window *s_screens[MAX_SCREENS];
static int s_num_screens;

Window *screen_create(WindowHandlers handlers) {
  Window *w = window_create();
  window_set_window_handlers(w, handlers);
  if (s_num_screens < MAX_SCREENS) s_screens[s_num_screens++] = w;
  else APP_LOG(APP_LOG_LEVEL_ERROR, "Raise MAX_SCREENS");
  return w;
}

void screens_close_except(Window *keep) {
  // The newest first, so that none of them shows as the one above it goes
  for (int i = s_num_screens - 1; i >= 0; i--) {
    Window *w = s_screens[i];
    if (w != keep && window_stack_contains_window(w)) window_stack_remove(w, false);
  }
}
