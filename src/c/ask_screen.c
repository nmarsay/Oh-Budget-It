#include "ask_screen.h"
#include "new_spend.h"
#include "screens.h"
#include "settings.h"
#include "storage_keys.h"
#include "text.h"

// In the same order as the answers in a spend
typedef struct { const char *text; int setting; } Question;
static const Question QUESTIONS[NUM_ANSWERS] = {
  {"Where?", KEY_ASK_WHERE},
  {"What?", KEY_ASK_WHAT},
};

static Window *s_windows[NUM_ANSWERS];
static TextLayer *s_text[NUM_ANSWERS][3];
static DictationSession *s_dictation;
static int s_question;  // the one being answered
static void (*s_done)(void);   // what to do after the last question
static void (*s_heard)(void);  // what to do after this answer

static void ask_from(int i);
static void ask_next(void) { ask_from(s_question + 1); }

static void heard(DictationSession *d, DictationSessionStatus status, char *text, void *ctx) {
  // If it didn't work, the watch has said why and the question is still on the screen
  if (status != DictationSessionStatusSuccess) return;
  char *answer = g_new_spend.answers[s_question];
  strncpy(answer, text, ANSWER_SIZE - 1);
  if (strlen(text) >= ANSWER_SIZE) {
    // Don't leave part of a letter that takes up more than one byte
    int n = ANSWER_SIZE - 1;
    while (n > 0 && (answer[n - 1] & 0xC0) == 0x80) n--;
    if (n > 0 && (answer[n - 1] & 0x80)) n--;
    answer[n] = '\0';
  }
  s_heard();
}
// The phone turns the speech into text
static bool can_listen(void) {
  if (!connection_service_peek_pebble_app_connection()) return false;
  if (!s_dictation) s_dictation = dictation_session_create(0, heard, NULL);
  return s_dictation != NULL;
}

// Asks the first question, from this one on, that is turned on. After the last one it is done.
static void ask_from(int i) {
  while (i < NUM_ANSWERS && !setting_is_on(QUESTIONS[i].setting)) i++;
  if (i < NUM_ANSWERS && can_listen()) window_stack_push(s_windows[i], true);
  else s_done();
}
void ask_screen_start(int question, void (*done)(void)) {
  s_done = done;
  ask_from(question);
}
bool ask_screen_listen(int question, void (*heard_it)(void)) {
  s_question = question;
  s_heard = heard_it;
  return can_listen() && dictation_session_start(s_dictation) == DictationSessionStatusSuccess;
}

// The buttons get a pointer to their question, not its number: the watch takes a zero to mean
// there is nothing to pass on, and passes the window instead
static int question_number(void *c) { return (const Question *)c - QUESTIONS; }
static void speak(ClickRecognizerRef r, void *c) {
  s_question = question_number(c);
  s_heard = ask_next;
  if (dictation_session_start(s_dictation) != DictationSessionStatusSuccess) {
    text_layer_set_text(s_text[s_question][1], "Can't listen");
  }
}
static void skip(ClickRecognizerRef r, void *c) {
  int i = question_number(c);
  g_new_spend.answers[i][0] = '\0';
  ask_from(i + 1);
}
static void clicks(void *ctx) {
  window_single_click_subscribe(BUTTON_ID_SELECT, speak);
  window_single_click_subscribe(BUTTON_ID_DOWN, skip);
}

static void load(Window *w) {
  int i = (int)window_get_user_data(w);
  Layer *root = window_get_root_layer(w);
  GSize size = layer_get_bounds(root).size;
  int hint = g_sizes->hint.height;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0), .from_middle = hint};
  Font font = g_sizes->done;  // the same for every question
  for (int j = 0; j < NUM_ANSWERS; j++) font = fit_bold(font, QUESTIONS[j].text, space);
  s_text[i][0] = text_label(root, size.h / 2 - hint, 1, font);
  text_layer_set_text(s_text[i][0], QUESTIONS[i].text);
  int first = font.height / 2;
  s_text[i][1] = text_hint_line(root, first, "Select: speak");
  s_text[i][2] = text_hint_line(root, first + hint * 5 / 4, "Down: skip");
}
static void unload(Window *w) {
  int i = (int)window_get_user_data(w);
  for (int j = 0; j < 3; j++) text_layer_destroy(s_text[i][j]);
}

void ask_screen_create(void) {
  for (int i = 0; i < NUM_ANSWERS; i++) {
    s_windows[i] = screen_create((WindowHandlers){.load = load, .unload = unload});
    window_set_user_data(s_windows[i], (void *)i);
    window_set_click_config_provider_with_context(s_windows[i], clicks, (void *)&QUESTIONS[i]);
  }
}
