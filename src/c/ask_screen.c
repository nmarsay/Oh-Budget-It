#include "ask_screen.h"
#include "new_spend.h"
#include "screens.h"
#include "settings.h"
#include "storage_keys.h"
#include "text.h"

static Window *s_window;
static TextLayer *s_text[3];
static DictationSession *s_dictation;
static char *s_answer;         // the one being spoken
static void (*s_done)(void);   // what to do after the question
static void (*s_heard)(void);  // what to do after this answer

static char *what(void) { return g_new_spend.answers[1]; }

static void heard(DictationSession *d, DictationSessionStatus status, char *text, void *ctx) {
  // If it didn't work, the watch has said why and the question is still on the screen
  if (status != DictationSessionStatusSuccess) return;
  strncpy(s_answer, text, ANSWER_SIZE - 1);
  if (strlen(text) >= ANSWER_SIZE) {
    // Don't leave part of a letter that takes up more than one byte
    int n = ANSWER_SIZE - 1;
    while (n > 0 && (s_answer[n - 1] & 0xC0) == 0x80) n--;
    if (n > 0 && (s_answer[n - 1] & 0x80)) n--;
    s_answer[n] = '\0';
  }
  s_heard();
}
// The phone turns the speech into text
static bool can_listen(void) {
  if (!connection_service_peek_pebble_app_connection()) return false;
  if (!s_dictation) s_dictation = dictation_session_create(0, heard, NULL);
  return s_dictation != NULL;
}

void ask_screen_start(void (*done)(void)) {
  s_done = done;
  if (setting_is_on(KEY_ASK_WHAT) && can_listen()) window_stack_push(s_window, true);
  else s_done();
}
bool ask_screen_listen(char *answer, void (*heard_it)(void)) {
  s_answer = answer;
  s_heard = heard_it;
  return can_listen() && dictation_session_start(s_dictation) == DictationSessionStatusSuccess;
}

static void speak(ClickRecognizerRef r, void *c) {
  if (!ask_screen_listen(what(), s_done)) text_layer_set_text(s_text[1], "Can't listen");
}
static void skip(ClickRecognizerRef r, void *c) {
  what()[0] = '\0';
  s_done();
}
static void clicks(void *ctx) {
  window_single_click_subscribe(BUTTON_ID_SELECT, speak);
  window_single_click_subscribe(BUTTON_ID_DOWN, skip);
}

static void load(Window *w) {
  Layer *root = window_get_root_layer(w);
  GSize size = layer_get_bounds(root).size;
  int hint = g_sizes->hint.height;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0), .from_middle = hint};
  Font font = fit_bold(g_sizes->done, "What?", space);
  s_text[0] = text_label(root, size.h / 2 - hint, 1, font);
  text_layer_set_text(s_text[0], "What?");
  int first = font.height / 2;
  s_text[1] = text_hint_line(root, first, "Select: speak");
  s_text[2] = text_hint_line(root, first + hint * 5 / 4, "Down: skip");
}
static void unload(Window *w) {
  for (int i = 0; i < 3; i++) text_layer_destroy(s_text[i]);
}

void ask_screen_create(void) {
  s_window = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_click_config_provider(s_window, clicks);
}
