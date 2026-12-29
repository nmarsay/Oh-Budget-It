#include "done_screen.h"
#include "phone.h"
#include "screens.h"
#include "text.h"

static AppTimer *s_exit_timer;
static char s_text[DONE_TEXT_SIZE];
static Font s_font;
static bool s_ends_in_name;

static void load(Window *w) {
  text_three_lines(window_get_root_layer(w), s_text, s_ends_in_name, &s_font);
}
static void quit(void *data) { window_stack_pop_all(false); }

void done_screen_open(bool ok, const char *text) {
  strncpy(s_text, text, sizeof(s_text) - 1);
  s_ends_in_name = ok;
  s_font = ok ? g_sizes->done : g_sizes->title;  // the longer message needs the room
  Window *w = screen_create((WindowHandlers){.load = load});
  // Push first: the system closes an app whose window stack is empty
  window_stack_push(w, true);
  screens_close_except(w);
  s_exit_timer = app_timer_register(5000, quit, NULL);
  phone_send_next();
}
void done_screen_all_sent(void) {
  if (s_exit_timer) app_timer_reschedule(s_exit_timer, 1000);
}
