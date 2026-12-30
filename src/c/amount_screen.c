#include "amount_screen.h"
#include "amount_view.h"
#include "currency.h"
#include "graph_screen.h"
#include "menus.h"
#include "new_spend.h"
#include "screens.h"
#include "settings.h"
#include "storage_keys.h"
#include "text.h"
#include "tween.h"
#include "where_screen.h"

#define MAX_POUNDS 9999
#define HOLD_FAST_MS 2000     // how long to hold a button before it speeds up

static Window *s_window;
static TextLayer *s_title, *s_hint;
static int s_pounds, s_pence;
static bool s_editing_pence;

static void show_amount(void) {
  static char s_select[24];
  amount_view_set(s_pounds, s_pence, s_editing_pence);
  text_layer_set_text(s_title, currency_text(s_editing_pence ? CURRENCY_MINOR : CURRENCY_MAJOR));
  snprintf(s_select, sizeof(s_select), "Select: %s", currency_text(CURRENCY_MINOR_LOWER));
  text_layer_set_text(s_hint, !s_editing_pence ? s_select
                              : s_pounds || s_pence ? setting_is_on(KEY_WHERE_FIRST) ? "Select: where" : "Select: category"
                              : "Select: graphs");
}

// How fast a held button counts, per second. Bigger amounts go faster.
static int hold_speed(void) {
  if (s_editing_pence) return 40;
  if (s_pounds < 100) return 36;      // 10 to 100 in 2.5 seconds
  if (s_pounds < 1000) return 180;    // 100 to 1,000 in 5 seconds
  return 900;                         // 1,000 to the limit in 10 seconds
}

// How much to add for this press: one at a time, until the button has been held
// long enough. After that it goes by the clock, so late button events don't slow it.
static int step_size(ClickRecognizerRef rec) {
  static int64_t s_start, s_last;
  static int s_part;                  // thousandths left over from the last step
  int64_t now = now_ms();
  int elapsed = now - s_last;
  s_last = now;
  if (!click_recognizer_is_repeating(rec)) {
    s_start = now;
    s_part = 0;
    return 1;
  }
  if (now - s_start < HOLD_FAST_MS) return 1;
  if (elapsed > 0) s_part += elapsed * hold_speed();
  int step = s_part / 1000;
  s_part %= 1000;
  return step;
}

static void change(ClickRecognizerRef rec, int dir) {
  int step = step_size(rec);
  if (s_editing_pence) s_pence = (s_pence + dir * (step % 100) + 100) % 100;
  else {
    s_pounds += dir * step;
    if (s_pounds < 0) s_pounds = 0;
    if (s_pounds > MAX_POUNDS) s_pounds = MAX_POUNDS;
  }
  show_amount();
  if (!click_recognizer_is_repeating(rec)) amount_view_bounce(dir);
}
static void up(ClickRecognizerRef r, void *c) { change(r, 1); }
static void down(ClickRecognizerRef r, void *c) { change(r, -1); }
static void select_amount(ClickRecognizerRef r, void *c) {
  if (!s_editing_pence) { s_editing_pence = true; show_amount(); }
  else if (s_pounds || s_pence) {
    g_new_spend.spend.pence = s_pounds * 100 + s_pence;
    if (setting_is_on(KEY_WHERE_FIRST)) where_screen_open();
    else menus_open_categories();
  } else graph_screen_open();
}
static void back(ClickRecognizerRef r, void *c) {
  if (s_editing_pence) { s_editing_pence = false; show_amount(); }
  else window_stack_pop(true);
}
static void clicks(void *ctx) {
  window_single_repeating_click_subscribe(BUTTON_ID_UP, 120, up);
  window_single_repeating_click_subscribe(BUTTON_ID_DOWN, 120, down);
  window_single_click_subscribe(BUTTON_ID_SELECT, select_amount);
  window_single_click_subscribe(BUTTON_ID_BACK, back);
}

static void load(Window *w) {
  Layer *root = window_get_root_layer(w);
  int mid = layer_get_bounds(root).size.h / 2;
  layer_add_child(root, amount_view_create(layer_get_bounds(root)));
  int radius = amount_view_scale(102);
  int title_y = amount_view_scale(59), hint_y = amount_view_scale(51);
  Space title_space = {.radius = radius, .from_middle = title_y};
  Space hint_space = {.radius = radius, .from_middle = hint_y};
  s_title = text_label(root, mid - title_y, 1, fit_bold(g_sizes->title, "Pounds", title_space));
  s_hint = text_label(root, mid + hint_y, 1, fit_plain(g_sizes->hint, "Select: category", hint_space));
  show_amount();
}

void amount_screen_refresh(void) { show_amount(); }

void amount_screen_open(void) {
  s_window = screen_create((WindowHandlers){.load = load});
  window_set_click_config_provider(s_window, clicks);
  text_init(layer_get_bounds(window_get_root_layer(s_window)).size.w);
  window_stack_push(s_window, true);
}
