#include <pebble.h>
#include "amount_view.h"

// Edit these to change the categories
static const char *CATS[] = {"Food", "Drinks", "Transport", "Shopping",
                             "Bills", "Fun", "Tech", "Other"};
#define NUM_CATS ((int)ARRAY_LENGTH(CATS))

#define MAX_QUEUE 30          // spends held on the watch until the phone gets them
#define MAX_POUNDS 9999
#define HOLD_FAST_MS 2000     // how long to hold a button before it speeds up
#define ROW_HEIGHT 46         // category list
#define ROW_INDENT 26
#define KEY_COUNT 1
#define KEY_FIRST 10

typedef struct { int32_t time; int32_t pence; int32_t cat; } Spend;

static Window *s_amount_win, *s_cat_win, *s_done_win;
static TextLayer *s_title, *s_hint, *s_done;
static MenuLayer *s_menu;
static int s_pounds, s_pence;
static bool s_editing_pence, s_sending;
static AppTimer *s_exit_timer;
static char s_done_buf[64];

static int queue_count(void) { return persist_read_int(KEY_COUNT); }

static void quit(void *data) { window_stack_pop_all(false); }

static void send_next(void) {
  if (s_sending || queue_count() == 0) return;
  Spend s;
  persist_read_data(KEY_FIRST, &s, sizeof(s));
  DictionaryIterator *it;
  if (app_message_outbox_begin(&it) != APP_MSG_OK) return;
  dict_write_int32(it, MESSAGE_KEY_Time, s.time);
  dict_write_int32(it, MESSAGE_KEY_Amount, s.pence);
  dict_write_cstring(it, MESSAGE_KEY_Category, CATS[s.cat]);
  s_sending = app_message_outbox_send() == APP_MSG_OK;
}

static void sent(DictionaryIterator *it, void *ctx) {
  s_sending = false;
  int n = queue_count();
  for (int i = 1; i < n; i++) {
    Spend s;
    persist_read_data(KEY_FIRST + i, &s, sizeof(s));
    persist_write_data(KEY_FIRST + i - 1, &s, sizeof(s));
  }
  if (n > 0) persist_write_int(KEY_COUNT, n - 1);
  if (n > 1) send_next();
  else if (s_exit_timer) app_timer_reschedule(s_exit_timer, 1000);
}

static void failed(DictionaryIterator *it, AppMessageResult r, void *ctx) { s_sending = false; }
static void received(DictionaryIterator *it, void *ctx) {
  if (dict_find(it, MESSAGE_KEY_Ready)) send_next();
}

static void show_amount(void) {
  amount_view_set(s_pounds, s_pence, s_editing_pence);
  text_layer_set_text(s_title, s_editing_pence ? "Pence" : "Pounds");
  text_layer_set_text(s_hint, s_editing_pence ? "Select: category" : "Select: pence");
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
  else if (s_pounds || s_pence) window_stack_push(s_cat_win, true);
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

static uint16_t rows(MenuLayer *m, uint16_t s, void *c) { return NUM_CATS; }
static int16_t row_height(MenuLayer *m, MenuIndex *i, void *c) { return ROW_HEIGHT; }

// How far in from the left the round screen starts, at a distance from its middle
static int curve_inset(int radius, int from_middle) {
  int x = 0;
  while (x < radius &&
         (radius - x) * (radius - x) + from_middle * from_middle > radius * radius) x++;
  return x;
}

// Left-aligned along the curve of the screen, like the watch's own menu. The
// selected category is shown by its size and colour instead of a highlight bar.
static void draw_row(GContext *g, const Layer *cell, MenuIndex *i, void *c) {
  bool selected = menu_layer_get_selected_index(s_menu).row == i->row;
  GRect menu = layer_get_bounds(menu_layer_get_layer(s_menu));
  int scroll = scroll_layer_get_content_offset(menu_layer_get_scroll_layer(s_menu)).y;
  int row_middle = i->row * ROW_HEIGHT + ROW_HEIGHT / 2 + scroll;
  int x = ROW_INDENT + curve_inset(menu.size.w / 2, abs(row_middle - menu.size.h / 2));
  graphics_context_set_text_color(g, selected ? GColorBlack : GColorDarkGray);
  graphics_draw_text(g, CATS[i->row],
                     fonts_get_system_font(selected ? FONT_KEY_GOTHIC_28_BOLD
                                                    : FONT_KEY_GOTHIC_24_BOLD),
                     GRect(x, selected ? 5 : 8, menu.size.w - x, ROW_HEIGHT),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
}
static void pick(MenuLayer *m, MenuIndex *i, void *c) {
  int n = queue_count();
  bool ok = n < MAX_QUEUE;
  if (ok) {
    Spend s = {(int32_t)time(NULL), s_pounds * 100 + s_pence, i->row};
    ok = persist_write_data(KEY_FIRST + n, &s, sizeof(s)) == (int)sizeof(s);
    if (ok) persist_write_int(KEY_COUNT, n + 1);
  }
  if (ok) snprintf(s_done_buf, sizeof(s_done_buf), "Saved\n£%d.%02d\n%s", s_pounds, s_pence, CATS[i->row]);
  else snprintf(s_done_buf, sizeof(s_done_buf), "NOT saved\nWatch is full.\nOpen phone app");
  // Push first: the system closes an app whose window stack is empty
  window_stack_push(s_done_win, true);
  window_stack_remove(s_cat_win, false);
  window_stack_remove(s_amount_win, false);
  s_exit_timer = app_timer_register(5000, quit, NULL);
  send_next();
}

static TextLayer *label(Layer *root, int y, int h, const char *font) {
  TextLayer *t = text_layer_create(GRect(0, y, layer_get_bounds(root).size.w, h));
  text_layer_set_text_alignment(t, GTextAlignmentCenter);
  text_layer_set_background_color(t, GColorClear);
  text_layer_set_font(t, fonts_get_system_font(font));
  layer_add_child(root, text_layer_get_layer(t));
  return t;
}

static void amount_load(Window *w) {
  Layer *root = window_get_root_layer(w);
  int mid = layer_get_bounds(root).size.h / 2;
  layer_add_child(root, amount_view_create(layer_get_bounds(root)));
  s_title = label(root, mid - 74, 30, FONT_KEY_GOTHIC_24_BOLD);
  s_hint = label(root, mid + 40, 26, FONT_KEY_GOTHIC_18);
  show_amount();
}
static void cat_load(Window *w) {
  Layer *root = window_get_root_layer(w);
  s_menu = menu_layer_create(layer_get_bounds(root));
  menu_layer_set_callbacks(s_menu, NULL, (MenuLayerCallbacks){
    .get_num_rows = rows, .get_cell_height = row_height, .draw_row = draw_row,
    .select_click = pick});
  menu_layer_set_highlight_colors(s_menu, GColorWhite, GColorBlack);
  menu_layer_set_click_config_onto_window(s_menu, w);
  layer_add_child(root, menu_layer_get_layer(s_menu));
}
static void done_load(Window *w) {
  Layer *root = window_get_root_layer(w);
  s_done = label(root, layer_get_bounds(root).size.h / 2 - 48, 100, FONT_KEY_GOTHIC_28_BOLD);
  text_layer_set_text(s_done, s_done_buf);
}

int main(void) {
  s_amount_win = window_create();
  s_cat_win = window_create();
  s_done_win = window_create();
  window_set_window_handlers(s_amount_win, (WindowHandlers){.load = amount_load});
  window_set_window_handlers(s_cat_win, (WindowHandlers){.load = cat_load});
  window_set_window_handlers(s_done_win, (WindowHandlers){.load = done_load});
  window_set_click_config_provider(s_amount_win, clicks);
  app_message_register_inbox_received(received);
  app_message_register_outbox_sent(sent);
  app_message_register_outbox_failed(failed);
  app_message_open(64, 128);
  window_stack_push(s_amount_win, true);
  app_event_loop();
}
