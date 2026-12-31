#include "where_screen.h"
#include "amount_view.h"
#include "ask_screen.h"
#include "list.h"
#include "menus.h"
#include "new_spend.h"
#include "phone.h"
#include "screens.h"
#include "settings.h"
#include "storage_keys.h"
#include "text.h"

#define MAX_NAMES 10
#define WAIT_MS 4000          // how long the phone has to answer before going on without it

enum { EXACT, CLOSE, NEW };   // how sure the phone is of a shop. The same ones are in src/pkjs/shops.js.

static Window *s_list_win, *s_what_win, *s_confirm_win;
static AppTimer *s_wait;
static PhoneCheck s_waiting;  // what the phone has been asked, if it hasn't answered

// Names from the phone. Each one ends where its new line was.
typedef struct { char text[PERSIST_STRING_MAX_LENGTH]; const char *names[MAX_NAMES]; int count; } Names;
static Names s_shops, s_whats;

static char s_offer[ANSWER_SIZE];  // the shop being asked about
static bool s_is_new;              // whether that is as a new one
static TextLayer *s_text[4];

static char *where(void) { return g_new_spend.answers[0]; }
static char *what(void) { return g_new_spend.answers[1]; }

// The shops, between a way to say one and a way to leave it out
static int count(void) { return s_shops.count + 2; }
static const char *name(int item) {
  return item == 0 ? "Say a shop" : item > s_shops.count ? "Skip" : s_shops.names[item - 1];
}
// The same colour as the ring around the amount
static GColor color(int item) { return amount_view_ring_color(); }
static GColor text_color(int item) { return amount_view_text_color(); }
static void pick(int item);
static List s_list = {.count = count, .name = name, .pick = pick, .color = color, .text_color = text_color};

// What is usually bought at the shop. The most usual is first, so it only takes one press.
static int what_count(void) { return s_whats.count + 2; }
static const char *what_name(int item) {
  return item < s_whats.count ? s_whats.names[item] : item == s_whats.count ? "Say it" : "Skip";
}
static void what_pick(int item);
static List s_what_list = {.count = what_count, .name = what_name, .pick = what_pick,
                           .color = color, .text_color = text_color};

static void split(Names *names) {
  names->count = 0;
  for (char *c = names->text; *c && names->count < MAX_NAMES;) {
    names->names[names->count++] = c;
    while (*c && *c != '\n') c++;
    if (*c) *c++ = '\0';
  }
}
void where_set_shops(const char *text) {
  char old[sizeof(s_shops.text)] = "";
  persist_read_string(KEY_SHOPS, old, sizeof(old));
  if (strcmp(old, text) == 0 || strlen(text) >= sizeof(old)) return;
  persist_write_string(KEY_SHOPS, text);
  strcpy(s_shops.text, text);
  split(&s_shops);
  list_refresh(&s_list);
}

static void waited(void *data) {
  s_wait = NULL;
  PhoneCheck check = s_waiting;
  phone_check(CHECK_NOTHING);
  where_answer(check, check == CHECK_WHERE ? where() : "", EXACT);
}
static void ask_phone(PhoneCheck check) {
  s_waiting = check;
  s_wait = app_timer_register(connection_service_peek_pebble_app_connection() ? WAIT_MS : 1, waited, NULL);
  phone_check(check);
}

static void find_category(void) { ask_phone(CHECK_CATEGORY); }
static void where_done(void) {
  if (setting_is_on(KEY_ASK_WHAT) && where()[0]) ask_phone(CHECK_WHAT);
  else ask_screen_start(find_category);
}
static void offer_whats(const char *text) {
  strncpy(s_whats.text, text, sizeof(s_whats.text) - 1);
  split(&s_whats);
  if (s_whats.count) window_stack_push(s_what_win, true);
  else ask_screen_start(find_category);
}
static void what_pick(int item) {
  if (s_waiting) return;
  memset(what(), 0, ANSWER_SIZE);
  if (item == s_whats.count && ask_screen_listen(what(), find_category)) return;
  if (item < s_whats.count) strncpy(what(), what_name(item), ANSWER_SIZE - 1);
  find_category();
}

static void confirm(bool is_new, const char *shop) {
  s_is_new = is_new;
  strncpy(s_offer, shop, sizeof(s_offer) - 1);
  window_stack_remove(s_confirm_win, false);
  window_stack_push(s_confirm_win, true);
}
void where_answer(int check, const char *text, int sure) {
  if (check == CHECK_NOTHING || check != (int)s_waiting) return;  // too late, or not asked for
  s_waiting = CHECK_NOTHING;
  if (s_wait) app_timer_cancel(s_wait);
  s_wait = NULL;
  if (!window_stack_contains_window(s_list_win)) return;  // backed out while waiting
  if (check == CHECK_CATEGORY) menus_guess_category(text, sure);
  else if (check == CHECK_WHAT) offer_whats(text);
  else if (sure != EXACT) confirm(sure == NEW, text);
  else {
    if (text != where()) strncpy(where(), text, ANSWER_SIZE - 1);
    where_done();
  }
}

static void heard(void) { ask_phone(CHECK_WHERE); }
static void listen(void) {
  if (!ask_screen_listen(where(), heard)) menus_open_categories();
}
static void pick(int item) {
  if (s_waiting) return;
  memset(g_new_spend.answers, 0, sizeof(g_new_spend.answers));
  if (item == 0) listen();
  else {
    if (item <= s_shops.count) strncpy(where(), name(item), ANSWER_SIZE - 1);
    where_done();
  }
}

static void yes(ClickRecognizerRef r, void *c) {
  if (s_waiting) return;
  strncpy(where(), s_offer, ANSWER_SIZE - 1);
  where_done();
}
static void no(ClickRecognizerRef r, void *c) {
  if (s_waiting) return;
  if (!s_is_new) { confirm(true, where()); return; }
  window_stack_pop(true);
  listen();
}
static void clicks(void *ctx) {
  window_single_click_subscribe(BUTTON_ID_SELECT, yes);
  window_single_click_subscribe(BUTTON_ID_DOWN, no);
}
static void load(Window *w) {
  Layer *root = window_get_root_layer(w);
  GSize size = layer_get_bounds(root).size;
  int hint = g_sizes->hint.height;
  Space space = {.width = size.w, .radius = PBL_IF_ROUND_ELSE(size.w / 2, 0), .from_middle = hint};
  Font font = fit_bold(g_sizes->done, s_offer, space);
  s_text[0] = text_hint_line(root, -hint * 3 / 2 - font.height / 2, s_is_new ? "Add new shop?" : "Did you mean");
  s_text[1] = text_label(root, size.h / 2 - hint / 2, 1, font);
  text_layer_set_overflow_mode(s_text[1], GTextOverflowModeTrailingEllipsis);
  text_layer_set_text(s_text[1], s_offer);
  int first = hint / 2 + font.height / 2;
  s_text[2] = text_hint_line(root, first, "Select: yes");
  s_text[3] = text_hint_line(root, first + hint * 5 / 4, s_is_new ? "Down: say again" : "Down: no");
}
static void unload(Window *w) {
  for (int i = 0; i < 4; i++) text_layer_destroy(s_text[i]);
}

void where_screen_create(void) {
  persist_read_string(KEY_SHOPS, s_shops.text, sizeof(s_shops.text));
  split(&s_shops);
  s_list_win = list_create(&s_list);
  s_what_win = list_create(&s_what_list);
  s_confirm_win = screen_create((WindowHandlers){.load = load, .unload = unload});
  window_set_click_config_provider(s_confirm_win, clicks);
}
void where_screen_open(void) { window_stack_push(s_list_win, true); }
