#include <pebble.h>
#include "amount_view.h"

// The categories until the phone sends the list from its settings page. The same list is
// in src/pkjs/index.js.
static const char *DEFAULT_CATS[] = {"Groceries", "Eating out", "Transport", "Entertainment",
                                     "Shopping", "Holidays", "Charity", "Bills", "General"};
#define NUM_DEFAULT_CATS ((int)ARRAY_LENGTH(DEFAULT_CATS))
#define MAX_CATS 20           // these two limits are in src/pkjs/index.js too
#define NAME_SIZE 24          // bytes in a category's name, with the one that ends it

// How many ways a spend is split, counting from one. The same list is in src/pkjs/index.js.
static const char *SPLITS[] = {"Personal", "Joint", "Three ways", "Four ways", "Five ways",
                               "Six ways", "Seven ways", "Eight ways", "Nine ways", "Ten ways"};

// What can be asked about a spend, and answered by speaking to the watch
static const char *QUESTIONS[] = {"Where?", "What?"};
#define NUM_QUESTIONS ((int)ARRAY_LENGTH(QUESTIONS))
#define ANSWER_SIZE 64        // bytes in an answer, with the one that ends it

#define MAX_QUEUE 30          // spends held on the watch until the phone gets them
#define MAX_HISTORY 7         // spends that can be undone. One key holds up to 256 bytes.
#define MAX_POUNDS 9999
#define HOLD_FAST_MS 2000     // how long to hold a button before it speeds up
#define KEY_COUNT 1
#define KEY_NUM_CATS 2
#define KEY_SPLITTING 3       // whether to ask how a spend is split
#define KEY_HISTORY 4         // the latest spends, for undo
#define KEY_FIRST_ASK 5       // whether to ask each question
#define KEY_FIRST 10          // the queue of spends
#define KEY_FIRST_CAT 100

// New fields go at the end, so spends queued by version 1.4.0, without a split, still load.
// The history holds several of these in one key, so it would need a new key.
// In the queue, a split of 0 means undo: the phone removes the spend saved at that time.
typedef struct { int32_t time; int32_t pence; char cat[NAME_SIZE]; int32_t split; } Spend;
typedef struct { int32_t time; int32_t pence; int32_t cat; } OldSpend;  // up to version 1.3.0
static const char *OLD_CATS[] = {"Food", "Drinks", "Transport", "Shopping",
                                 "Bills", "Fun", "Tech", "Other"};
// The queue has the answers too. Spends without any are stored as just the first part.
typedef struct { Spend spend; char answers[2][ANSWER_SIZE]; } QueuedSpend;

// Text sizes for the watch's Text Size setting. The amount itself stays the same.
// The category list has the row heights of the Round 2's own app menu. Text that is too
// wide for a smaller screen steps down a size; see fit_font().
typedef struct { const char *key; int height; } Font;
typedef struct { Font title, hint, row, done; int selected_height, row_height; } TextSizes;
static const TextSizes TEXT_SMALL = {
  .title = {FONT_KEY_GOTHIC_18_BOLD, 18}, .hint = {FONT_KEY_GOTHIC_14, 14},
  .row = {FONT_KEY_GOTHIC_18_BOLD, 18}, .done = {FONT_KEY_GOTHIC_24_BOLD, 24},
  .selected_height = 52, .row_height = 38};
static const TextSizes TEXT_MEDIUM = {
  .title = {FONT_KEY_GOTHIC_24_BOLD, 24}, .hint = {FONT_KEY_GOTHIC_18, 18},
  .row = {FONT_KEY_GOTHIC_24_BOLD, 24}, .done = {FONT_KEY_GOTHIC_28_BOLD, 28},
  .selected_height = 55, .row_height = 45};
// The watch has this font for its own big titles, but the SDK doesn't list it.
// Software without it would give a tiny font, so usable_font() checks for that.
#define FONT_KEY_BIG_ROW "RESOURCE_ID_GOTHIC_36_BOLD"
static const TextSizes TEXT_LARGE = {
  .title = {FONT_KEY_GOTHIC_28_BOLD, 28}, .hint = {FONT_KEY_GOTHIC_24, 24},
  .row = {FONT_KEY_BIG_ROW, 36}, .done = {FONT_KEY_BITHAM_42_BOLD, 42},
  .selected_height = 66, .row_height = 56};
static const TextSizes *s_sizes;

// Sizes to step down through
static const Font BOLD_FONTS[] = {
  {FONT_KEY_BITHAM_42_BOLD, 42}, {FONT_KEY_GOTHIC_28_BOLD, 28}, {FONT_KEY_GOTHIC_24_BOLD, 24},
  {FONT_KEY_GOTHIC_18_BOLD, 18}, {FONT_KEY_GOTHIC_14_BOLD, 14}};
static const Font PLAIN_FONTS[] = {
  {FONT_KEY_GOTHIC_24, 24}, {FONT_KEY_GOTHIC_18, 18}, {FONT_KEY_GOTHIC_14, 14}};

static Font usable_font(Font font, Font spare) {
  GSize size = graphics_text_layout_get_content_size("A", fonts_get_system_font(font.key),
      GRect(0, 0, 100, 100), GTextOverflowModeWordWrap, GTextAlignmentLeft);
  return size.h < font.height ? spare : font;
}

static int text_width(const char *text, Font font) {
  return graphics_text_layout_get_content_size(text, fonts_get_system_font(font.key),
      GRect(0, 0, 500, 60), GTextOverflowModeWordWrap, GTextAlignmentLeft).w;
}

// How far in from the left a circle starts, at a distance from its middle
static int curve_inset(int radius, int from_middle) {
  int x = 0;
  while (x < radius &&
         (radius - x) * (radius - x) + from_middle * from_middle > radius * radius) x++;
  return x;
}
// The first font, from this one down, in which a centred line of text fits the space.
// That is either a width or, if there is a radius, a circle whose middle is some way
// above or below the line. The circle has to be wide enough at the line's far edge.
typedef struct { int width, radius, from_middle; } Space;
static Font fit_font(Font font, const Font *smaller, int count, const char *text, Space space) {
  for (int i = 0; i < count; i++) {
    int width = space.width;
    if (space.radius) {
      width = 2 * (space.radius - curve_inset(space.radius, space.from_middle + font.height / 2));
    }
    if (text_width(text, font) <= width) break;
    if (smaller[i].height < font.height) font = smaller[i];
  }
  return font;
}
static Font fit_bold(Font font, const char *text, Space space) {
  return fit_font(font, BOLD_FONTS, ARRAY_LENGTH(BOLD_FONTS), text, space);
}
static Font fit_plain(Font font, const char *text, Space space) {
  return fit_font(font, PLAIN_FONTS, ARRAY_LENGTH(PLAIN_FONTS), text, space);
}

// The Time 2 and Round 2 report their Small, Medium and Large settings one step up
static const TextSizes *sizes_for(PreferredContentSize size, int screen_width) {
  int step = (int)size - (screen_width >= 200 ? 1 : 0);
  if (step >= (int)PreferredContentSizeLarge) return &TEXT_LARGE;
  if (step == (int)PreferredContentSizeMedium) return &TEXT_MEDIUM;
  return &TEXT_SMALL;
}

// Where to put a line of text so its letters are centred on a point
static int text_top(int middle, Font font) { return middle - font.height * 16 / 25; }

static Window *s_amount_win, *s_cat_win, *s_split_win, *s_done_win;
static Window *s_menu_win, *s_undo_win;
static Window *s_ask_wins[2];  // one for each question
static TextLayer *s_title, *s_hint, *s_done;
// A list to pick from. It is upside down on the watch: the first item is at the bottom, where
// the list opens, so the Up button that raised the amount carries on to the next item.
typedef struct {
  MenuLayer *menu;
  Font font;
  int (*count)(void);
  const char *(*name)(int item);
  void (*pick)(int item);
} List;
static int s_pounds, s_pence;
static bool s_editing_pence, s_sending;
static AppTimer *s_exit_timer;
static char s_done_buf[64];
static Font s_done_font;

static char s_cats[MAX_CATS][NAME_SIZE];
static int s_num_cats;

static void load_cats(void) {
  s_num_cats = persist_read_int(KEY_NUM_CATS);
  if (s_num_cats > MAX_CATS) s_num_cats = MAX_CATS;
  for (int i = 0; i < s_num_cats; i++) {
    persist_read_string(KEY_FIRST_CAT + i, s_cats[i], NAME_SIZE);
  }
  if (s_num_cats > 0) return;
  s_num_cats = NUM_DEFAULT_CATS;
  for (int i = 0; i < s_num_cats; i++) strncpy(s_cats[i], DEFAULT_CATS[i], NAME_SIZE - 1);
}

// Takes the list from the phone, with commas between the names. Returns true if it is new.
static bool set_cats(const char *text) {
  int n = 0;
  bool changed = false;
  while (*text && n < MAX_CATS) {
    int length = 0;
    while (text[length] && text[length] != ',') length++;
    if (length > 0 && length < NAME_SIZE) {
      char name[NAME_SIZE] = "";
      memcpy(name, text, length);
      if (n >= s_num_cats || strcmp(name, s_cats[n]) != 0) {
        changed = true;
        memcpy(s_cats[n], name, NAME_SIZE);
      }
      n++;
    }
    text += length;
    if (*text) text++;
  }
  if (n == 0 || (!changed && n == s_num_cats)) return false;
  s_num_cats = n;
  for (int i = 0; i < n; i++) persist_write_string(KEY_FIRST_CAT + i, s_cats[i]);
  persist_write_int(KEY_NUM_CATS, n);
  return true;
}


static int queue_count(void) { return persist_read_int(KEY_COUNT); }

static void read_queued(int i, QueuedSpend *q) {
  *q = (QueuedSpend){.spend = {.split = 1}};
  if (persist_get_size(KEY_FIRST + i) == (int)sizeof(OldSpend)) {
    OldSpend old;
    persist_read_data(KEY_FIRST + i, &old, sizeof(old));
    q->spend.time = old.time;
    q->spend.pence = old.pence;
    strncpy(q->spend.cat, OLD_CATS[old.cat % (int)ARRAY_LENGTH(OLD_CATS)], NAME_SIZE - 1);
  } else persist_read_data(KEY_FIRST + i, q, sizeof(*q));
}
static bool write_queued(int i, const QueuedSpend *q) {
  int size = q->answers[0][0] || q->answers[1][0] ? sizeof(*q) : sizeof(q->spend);
  return persist_write_data(KEY_FIRST + i, q, size) == size;
}

static bool add_to_queue(const QueuedSpend *q) {
  int n = queue_count();
  if (n >= MAX_QUEUE || !write_queued(n, q)) return false;
  persist_write_int(KEY_COUNT, n + 1);
  return true;
}
// The history is oldest first. Returns how many spends it holds.
static int load_history(Spend *history) {
  int size = persist_get_size(KEY_HISTORY);
  if (size <= 0) return 0;
  persist_read_data(KEY_HISTORY, history, size);
  return size / (int)sizeof(Spend);
}
static void save_history(const Spend *history, int n) {
  if (n > 0) persist_write_data(KEY_HISTORY, history, n * sizeof(Spend));
  else persist_delete(KEY_HISTORY);
}
// Forgets the spends up to a time, after the history was deleted on the phone
static void clear_history(int32_t time) {
  Spend history[MAX_HISTORY];
  int n = load_history(history), old = 0;
  while (old < n && history[old].time <= time) old++;
  if (old == 0) return;
  memmove(history, history + old, (n - old) * sizeof(Spend));
  save_history(history, n - old);
}
static void add_to_history(const Spend *s) {
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  if (n == MAX_HISTORY) memmove(history, history + 1, --n * sizeof(Spend));
  history[n] = *s;
  save_history(history, n + 1);
}

static void quit(void *data) { window_stack_pop_all(false); }

static void send_next(void) {
  if (s_sending || queue_count() == 0) return;
  QueuedSpend q;
  read_queued(0, &q);
  Spend s = q.spend;
  DictionaryIterator *it;
  if (app_message_outbox_begin(&it) != APP_MSG_OK) return;
  if (s.split == 0) {
    dict_write_int32(it, MESSAGE_KEY_Undo, s.time);
  } else {
    dict_write_int32(it, MESSAGE_KEY_Time, s.time);
    dict_write_int32(it, MESSAGE_KEY_Amount, s.pence);
    dict_write_cstring(it, MESSAGE_KEY_Category, s.cat);
    dict_write_int32(it, MESSAGE_KEY_Split, s.split);
    dict_write_cstring(it, MESSAGE_KEY_Where, q.answers[0]);
    dict_write_cstring(it, MESSAGE_KEY_What, q.answers[1]);
  }
  s_sending = app_message_outbox_send() == APP_MSG_OK;
}

static void sent(DictionaryIterator *it, void *ctx) {
  s_sending = false;
  int n = queue_count();
  for (int i = 1; i < n; i++) {
    QueuedSpend q;
    read_queued(i, &q);
    write_queued(i - 1, &q);
  }
  if (n > 0) persist_write_int(KEY_COUNT, n - 1);
  if (n > 1) send_next();
  else if (s_exit_timer) app_timer_reschedule(s_exit_timer, 1000);
}

static void failed(DictionaryIterator *it, AppMessageResult r, void *ctx) { s_sending = false; }

static void show_amount(void) {
  amount_view_set(s_pounds, s_pence, s_editing_pence);
  text_layer_set_text(s_title, s_editing_pence ? "Pence" : "Pounds");
  text_layer_set_text(s_hint, !s_editing_pence ? "Select: pence"
                              : s_pounds || s_pence ? "Select: category" : "Select: menu");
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
  else window_stack_push(s_pounds || s_pence ? s_cat_win : s_menu_win, true);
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

static int item_in_row(const List *list, int row) { return list->count() - 1 - row; }
static uint16_t rows(MenuLayer *m, uint16_t s, void *c) { return ((List *)c)->count(); }
static int16_t row_height(MenuLayer *m, MenuIndex *i, void *c) {
  // On round screens the selected row, which stays in the middle, is taller
  bool taller = PBL_IF_ROUND_ELSE(menu_layer_is_index_selected(m, i), false);
  return taller ? s_sizes->selected_height : s_sizes->row_height;
}

static int row_indent(int width) { return PBL_IF_ROUND_ELSE(width / 10, width / 20); }

// Left-aligned like the watch's own menu, which follows the curve of a round screen
static void draw_row(GContext *g, const Layer *cell, MenuIndex *i, void *c) {
  const List *list = c;
  GSize size = layer_get_bounds(cell).size;
  int x = row_indent(size.w), right = size.w;
#ifdef PBL_ROUND
  int radius = size.w / 2;
  int row_middle = layer_convert_point_to_screen(cell, GPoint(0, size.h / 2)).y;
  int inset = curve_inset(radius, abs(row_middle - radius));
  x += inset;
  right -= inset;
#endif
  graphics_context_set_text_color(
      g, menu_cell_layer_is_highlighted(cell) ? amount_view_text_color() : GColorBlack);
  // Only tall enough for one line, so a name that is too long ends in dots
  graphics_draw_text(g, list->name(item_in_row(list, i->row)),
                     fonts_get_system_font(list->font.key),
                     GRect(x, text_top(size.h / 2, list->font), right - x,
                           list->font.height * 3 / 2),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
}
static void pick_row(MenuLayer *m, MenuIndex *i, void *c) {
  const List *list = c;
  list->pick(item_in_row(list, i->row));
}

// What has been picked and said for this spend
static char s_cat[NAME_SIZE];
static int s_split;
static char s_answers[2][ANSWER_SIZE];

static void close_window(Window *w) {
  if (window_stack_contains_window(w)) window_stack_remove(w, false);
}
// The last screen. The app closes soon after it.
static void show_done(bool ok) {
  s_done_font = ok ? s_sizes->done : s_sizes->title;  // the longer message needs the room
  // Push first: the system closes an app whose window stack is empty
  window_stack_push(s_done_win, true);
  for (int i = 0; i < NUM_QUESTIONS; i++) close_window(s_ask_wins[i]);
  close_window(s_split_win);
  close_window(s_cat_win);
  close_window(s_undo_win);
  close_window(s_menu_win);
  close_window(s_amount_win);
  s_exit_timer = app_timer_register(5000, quit, NULL);
  send_next();
}
static void save_spend(void) {
  int pence = s_pounds * 100 + s_pence, split = s_split;
  QueuedSpend q = {.spend = {.time = time(NULL), .pence = pence, .split = split}};
  strncpy(q.spend.cat, s_cat, NAME_SIZE - 1);
  memcpy(q.answers, s_answers, sizeof(q.answers));
  bool ok = add_to_queue(&q);
  if (ok) {
    add_to_history(&q.spend);
    int share = (pence + split / 2) / split;  // to the nearest penny
    snprintf(s_done_buf, sizeof(s_done_buf), "%s\n£%d.%02d\n%s",
             split > 1 ? "Your share" : "Saved", share / 100, share % 100, s_cat);
  } else snprintf(s_done_buf, sizeof(s_done_buf), "NOT saved\nWatch is full.\nOpen phone app");
  show_done(ok);
}

static DictationSession *s_dictation;
static int s_question;  // the one being answered
static TextLayer *s_ask_text[2][3];

// Asks the first question, from this one on, that is turned on in the settings. After the
// last one it saves the spend. Without a microphone or the phone it saves it straight away.
static void ask_from(int i);

static void heard(DictationSession *d, DictationSessionStatus status, char *text, void *ctx) {
  // If it didn't work, the watch has said why and the question is still on the screen
  if (status != DictationSessionStatusSuccess) return;
  char *answer = s_answers[s_question];
  strncpy(answer, text, ANSWER_SIZE - 1);
  if (strlen(text) >= ANSWER_SIZE) {
    // Don't leave part of a letter that takes up more than one byte
    int n = ANSWER_SIZE - 1;
    while (n > 0 && (answer[n - 1] & 0xC0) == 0x80) n--;
    if (n > 0 && (answer[n - 1] & 0x80)) n--;
    answer[n] = '\0';
  }
  ask_from(s_question + 1);
}
static bool can_listen(void) {
#ifdef PBL_MICROPHONE
  if (!s_dictation) s_dictation = dictation_session_create(0, heard, NULL);
#endif
  return s_dictation != NULL;
}
static void ask_from(int i) {
  while (i < NUM_QUESTIONS && !persist_read_bool(KEY_FIRST_ASK + i)) i++;
  if (i < NUM_QUESTIONS && can_listen()) window_stack_push(s_ask_wins[i], true);
  else save_spend();
}
static void start_asking(int split) {
  s_split = split;
  memset(s_answers, 0, sizeof(s_answers));
  ask_from(0);
}
// The buttons get a pointer to their question, not its number: the watch takes a zero to mean
// there is nothing to pass on, and passes the window instead
static int question_number(void *c) { return (const char **)c - QUESTIONS; }
static void ask_speak(ClickRecognizerRef r, void *c) {
#ifdef PBL_MICROPHONE
  s_question = question_number(c);
  if (dictation_session_start(s_dictation) != DictationSessionStatusSuccess) {
    text_layer_set_text(s_ask_text[s_question][1], "Can't listen");
  }
#endif
}
static void ask_skip(ClickRecognizerRef r, void *c) {
  int i = question_number(c);
  s_answers[i][0] = '\0';
  ask_from(i + 1);
}
static void ask_clicks(void *ctx) {
  window_single_click_subscribe(BUTTON_ID_SELECT, ask_speak);
  window_single_click_subscribe(BUTTON_ID_DOWN, ask_skip);
}

// Three lines about the latest spend, such as "Remove?", its full cost and its category
static void describe_last(char *text, int size, const char *heading, const Spend *s) {
  int pence = s->pence;
  snprintf(text, size, "%s\n£%d.%02d\n%s", heading, pence / 100, pence % 100, s->cat);
}
static bool s_undo_shown;  // whether the screen shows a spend, rather than that there is none
static void undo_last(ClickRecognizerRef r, void *c) {
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  if (n == 0 || !s_undo_shown) { window_stack_pop(true); return; }
  Spend *last = &history[n - 1];
  QueuedSpend undo = {.spend = *last};
  undo.spend.split = 0;
  bool ok = add_to_queue(&undo);
  if (ok) {
    describe_last(s_done_buf, sizeof(s_done_buf), "Removed", last);
    save_history(history, n - 1);
  } else snprintf(s_done_buf, sizeof(s_done_buf), "NOT removed\nWatch is full.\nOpen phone app");
  show_done(ok);
}
static void undo_clicks(void *ctx) { window_single_click_subscribe(BUTTON_ID_SELECT, undo_last); }
static int cat_count(void) { return s_num_cats; }
static const char *cat_name(int item) { return s_cats[item]; }
static void cat_pick(int item) {
  strncpy(s_cat, s_cats[item], NAME_SIZE - 1);
  if (persist_read_bool(KEY_SPLITTING)) window_stack_push(s_split_win, true);
  else start_asking(1);
}
static List s_cat_list = {.count = cat_count, .name = cat_name, .pick = cat_pick};

static int split_count(void) { return ARRAY_LENGTH(SPLITS); }
static const char *split_name(int item) { return SPLITS[item]; }
static void split_pick(int item) { start_asking(item + 1); }
static List s_split_list = {.count = split_count, .name = split_name, .pick = split_pick};

// The menu that opens from £0.00. To add an option, add its name and what it does.
static void open_undo(void) { window_stack_push(s_undo_win, true); }
static const struct { const char *name; void (*start)(void); } OPTIONS[] = {
  {"Undo last", open_undo},
};
static int option_count(void) { return ARRAY_LENGTH(OPTIONS); }
static const char *option_name(int item) { return OPTIONS[item].name; }
static void option_pick(int item) { OPTIONS[item].start(); }
static List s_option_list = {.count = option_count, .name = option_name, .pick = option_pick};

// Centred text, with its first line's letters centred on a height
static TextLayer *label(Layer *root, int middle, int lines, Font font) {
  TextLayer *t = text_layer_create(GRect(0, text_top(middle, font), layer_get_bounds(root).size.w,
                                         lines * font.height + font.height / 2));
  text_layer_set_text_alignment(t, GTextAlignmentCenter);
  text_layer_set_background_color(t, GColorClear);
  text_layer_set_font(t, fonts_get_system_font(font.key));
  layer_add_child(root, text_layer_get_layer(t));
  return t;
}

static void amount_load(Window *w) {
  Layer *root = window_get_root_layer(w);
  int mid = layer_get_bounds(root).size.h / 2;
  layer_add_child(root, amount_view_create(layer_get_bounds(root)));
  int radius = amount_view_scale(102);
  int title_y = amount_view_scale(59), hint_y = amount_view_scale(51);
  Space title_space = {.radius = radius, .from_middle = title_y};
  Space hint_space = {.radius = radius, .from_middle = hint_y};
  s_title = label(root, mid - title_y, 1, fit_bold(s_sizes->title, "Pounds", title_space));
  s_hint = label(root, mid + hint_y, 1, fit_plain(s_sizes->hint, "Select: category", hint_space));
  show_amount();
}
// The largest size in which every name fits, but no smaller than the other text
static void choose_row_font(List *list, int width) {
  // On round screens, names have to fit the rows above and below the selected one
  Space space = {.width = width - 2 * row_indent(width), .radius = PBL_IF_ROUND_ELSE(width / 2, 0),
                 .from_middle = (s_sizes->selected_height + s_sizes->row_height) / 2};
  Font font = usable_font(s_sizes->row, s_sizes->title);
  for (int i = 0; i < list->count(); i++) font = fit_bold(font, list->name(i), space);
  list->font = font.height < s_sizes->title.height ? s_sizes->title : font;
}
static void start_at_bottom(const List *list) {
  menu_layer_set_selected_index(list->menu, MenuIndex(0, list->count() - 1),
                                PBL_IF_ROUND_ELSE(MenuRowAlignCenter, MenuRowAlignBottom), false);
}
static void list_load(Window *w, List *list) {
  Layer *root = window_get_root_layer(w);
  // On round screens, only as tall as the rows that fit whole, like the watch's own menu
  GRect frame = layer_get_bounds(root);
  choose_row_font(list, frame.size.w);
  int spare = frame.size.h - s_sizes->selected_height;
  int margin = PBL_IF_ROUND_ELSE(spare % (2 * s_sizes->row_height) / 2, 0);
  if (list->menu) menu_layer_destroy(list->menu);  // left from an earlier visit
  list->menu = menu_layer_create(grect_inset(frame, GEdgeInsets(margin, 0)));
  menu_layer_set_callbacks(list->menu, list, (MenuLayerCallbacks){
    .get_num_rows = rows, .get_cell_height = row_height, .draw_row = draw_row,
    .select_click = pick_row});
  // The highlight bar matches the ring around the amount
  menu_layer_set_highlight_colors(list->menu, amount_view_ring_color(), amount_view_text_color());
  menu_layer_set_click_config_onto_window(list->menu, w);
  layer_add_child(root, menu_layer_get_layer(list->menu));
  start_at_bottom(list);
}
static void cat_load(Window *w) { list_load(w, &s_cat_list); }
static void split_load(Window *w) { list_load(w, &s_split_list); }
static void menu_load(Window *w) { list_load(w, &s_option_list); }
// Three centred lines, in the largest font, from this one down, in which each of them fits
static TextLayer *three_lines(Layer *root, const char *text, Font *font) {
  GSize size = layer_get_bounds(root).size;
  int mid = size.h / 2;
  char line[32];
  const char *start = text;
  for (int i = 0; i < 3; i++) {
    int length = 0;
    while (start[length] && start[length] != '\n' && length < (int)sizeof(line) - 1) length++;
    memcpy(line, start, length);
    line[length] = '\0';
    start += length + 1;
    Space space = {.width = size.w - 4, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0),
                   .from_middle = i == 1 ? 0 : font->height};
    *font = fit_bold(*font, line, space);
  }
  // The second line goes in the middle of the screen
  TextLayer *t = label(root, mid - font->height, 3, *font);
  text_layer_set_text(t, text);
  return t;
}
static void done_load(Window *w) {
  s_done = three_lines(window_get_root_layer(w), s_done_buf, &s_done_font);
}

// A line of small text below the middle
static TextLayer *hint_line(Layer *root, int from_middle, const char *text) {
  GSize size = layer_get_bounds(root).size;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0),
                 .from_middle = from_middle};
  TextLayer *t = label(root, size.h / 2 + from_middle, 1, fit_plain(s_sizes->hint, text, space));
  text_layer_set_text(t, text);
  return t;
}

static void ask_load(Window *w) {
  int i = (int)window_get_user_data(w);
  Layer *root = window_get_root_layer(w);
  GSize size = layer_get_bounds(root).size;
  int hint = s_sizes->hint.height;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0), .from_middle = hint};
  Font font = s_sizes->done;  // the same for every question
  for (int j = 0; j < NUM_QUESTIONS; j++) font = fit_bold(font, QUESTIONS[j], space);
  s_ask_text[i][0] = label(root, size.h / 2 - hint, 1, font);
  text_layer_set_text(s_ask_text[i][0], QUESTIONS[i]);
  int first = font.height / 2;
  s_ask_text[i][1] = hint_line(root, first, "Select: speak");
  s_ask_text[i][2] = hint_line(root, first + hint * 5 / 4, "Down: skip");
}
static void ask_unload(Window *w) {
  int i = (int)window_get_user_data(w);
  for (int j = 0; j < 3; j++) text_layer_destroy(s_ask_text[i][j]);
}

static TextLayer *s_undo_text, *s_undo_hint;
static void undo_load(Window *w) {
  static char s_text[64];
  Layer *root = window_get_root_layer(w);
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  s_undo_shown = n > 0;
  if (s_undo_shown) describe_last(s_text, sizeof(s_text), "Remove?", &history[n - 1]);
  else snprintf(s_text, sizeof(s_text), "There is\nnothing\nto undo");
  Font font = s_sizes->done;
  s_undo_text = three_lines(root, s_text, &font);
  // Just below the three lines
  s_undo_hint = hint_line(root, font.height * 3 / 2 + s_sizes->hint.height * 3 / 4,
                          s_undo_shown ? "Select: yes" : "Select: back");
}
static void undo_unload(Window *w) {
  text_layer_destroy(s_undo_text);
  text_layer_destroy(s_undo_hint);
}

static void received(DictionaryIterator *it, void *ctx) {
  Tuple *cats = dict_find(it, MESSAGE_KEY_Categories);
  if (cats && cats->type == TUPLE_CSTRING && set_cats(cats->value->cstring) &&
      s_cat_list.menu) {
    choose_row_font(&s_cat_list, layer_get_bounds(menu_layer_get_layer(s_cat_list.menu)).size.w);
    menu_layer_reload_data(s_cat_list.menu);
    start_at_bottom(&s_cat_list);
  }
  Tuple *splitting = dict_find(it, MESSAGE_KEY_Splitting);
  if (splitting) persist_write_bool(KEY_SPLITTING, splitting->value->int32 != 0);
  Tuple *asks[] = {dict_find(it, MESSAGE_KEY_AskWhere), dict_find(it, MESSAGE_KEY_AskWhat)};
  for (int i = 0; i < NUM_QUESTIONS; i++) {
    if (asks[i]) persist_write_bool(KEY_FIRST_ASK + i, asks[i]->value->int32 != 0);
  }
  Tuple *cleared = dict_find(it, MESSAGE_KEY_Cleared);
  if (cleared) clear_history(cleared->value->int32);
  // The phone sends its latest spend, for a watch that has none in its history. If there is
  // a queue, that spend may be about to change.
  Tuple *when = dict_find(it, MESSAGE_KEY_Time), *pence = dict_find(it, MESSAGE_KEY_Amount);
  Tuple *cat = dict_find(it, MESSAGE_KEY_Category), *split = dict_find(it, MESSAGE_KEY_Split);
  if (when && pence && cat && split && queue_count() == 0 && !persist_exists(KEY_HISTORY)) {
    Spend s = {.time = when->value->int32, .pence = pence->value->int32,
               .split = split->value->int32};
    strncpy(s.cat, cat->value->cstring, NAME_SIZE - 1);
    add_to_history(&s);
  }
  if (dict_find(it, MESSAGE_KEY_Ready)) send_next();
}

int main(void) {
  load_cats();
  s_amount_win = window_create();
  int width = layer_get_bounds(window_get_root_layer(s_amount_win)).size.w;
  s_sizes = sizes_for(preferred_content_size(), width);

  s_cat_win = window_create();
  s_split_win = window_create();
  s_menu_win = window_create();
  s_undo_win = window_create();
  s_done_win = window_create();
  window_set_window_handlers(s_amount_win, (WindowHandlers){.load = amount_load});
  window_set_window_handlers(s_cat_win, (WindowHandlers){.load = cat_load});
  window_set_window_handlers(s_split_win, (WindowHandlers){.load = split_load});
  window_set_window_handlers(s_menu_win, (WindowHandlers){.load = menu_load});
  window_set_window_handlers(s_undo_win, (WindowHandlers){.load = undo_load, .unload = undo_unload});
  window_set_click_config_provider(s_undo_win, undo_clicks);
  window_set_window_handlers(s_done_win, (WindowHandlers){.load = done_load});
  for (int i = 0; i < NUM_QUESTIONS; i++) {
    s_ask_wins[i] = window_create();
    window_set_user_data(s_ask_wins[i], (void *)i);
    window_set_window_handlers(s_ask_wins[i], (WindowHandlers){.load = ask_load, .unload = ask_unload});
    window_set_click_config_provider_with_context(s_ask_wins[i], ask_clicks, &QUESTIONS[i]);
  }
  window_set_click_config_provider(s_amount_win, clicks);
  app_message_register_inbox_received(received);
  app_message_register_outbox_sent(sent);
  app_message_register_outbox_failed(failed);
  app_message_open(MAX_CATS * NAME_SIZE + 192, 256);
  window_stack_push(s_amount_win, true);
  app_event_loop();
}
