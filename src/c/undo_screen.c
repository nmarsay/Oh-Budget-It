#include "undo_screen.h"
#include "currency.h"
#include "done_screen.h"
#include "screens.h"
#include "spends.h"
#include "text.h"

static Window *s_window;
static TextLayer *s_text, *s_hint;
static bool s_shown;  // whether the screen shows a spend, rather than that there is none

// Three lines about a spend, such as "Remove?", its full cost and its category
static void describe(char *text, int size, const char *heading, const Spend *s) {
  char cost[MONEY_SIZE];
  money_write(cost, s->pence);
  snprintf(text, size, "%s\n%s\n%s", heading, cost, s->cat);
}

static void undo_last(ClickRecognizerRef r, void *c) {
  Spend last;
  if (!s_shown || !history_last(&last)) { window_stack_pop(true); return; }
  QueuedSpend undo = {.spend = last};
  undo.spend.split = -last.split;
  if (!queue_add(&undo)) {
    done_screen_open(false, "NOT removed\nWatch is full.\nOpen phone app");
    return;
  }
  history_remove_last();
  char text[DONE_TEXT_SIZE];
  describe(text, sizeof(text), "Removed", &last);
  done_screen_open(true, text);
}
static void clicks(void *ctx) { window_single_click_subscribe(BUTTON_ID_SELECT, undo_last); }

static void load(Window *w) {
  static char s_buffer[64];
  Layer *root = window_get_root_layer(w);
  Spend last;
  s_shown = history_last(&last);
  if (s_shown) describe(s_buffer, sizeof(s_buffer), "Remove?", &last);
  else snprintf(s_buffer, sizeof(s_buffer), "There is\nnothing\nto undo");
  Font font = g_sizes->done;
  s_text = text_three_lines(root, s_buffer, s_shown, &font);
  // Just below the three lines
  s_hint = text_hint_line(root, font.height * 3 / 2 + g_sizes->hint.height * 3 / 4,
                          s_shown ? "Select: yes" : "Select: back");
}
static void unload(Window *w) {
  text_layer_destroy(s_text);
  text_layer_destroy(s_hint);
}

void undo_screen_create(void) {
  s_window = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_click_config_provider(s_window, clicks);
}
void undo_screen_open(void) { window_stack_push(s_window, true); }
