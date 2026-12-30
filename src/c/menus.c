#include "menus.h"
#include "amount_view.h"
#include "ask_screen.h"
#include "list.h"
#include "new_spend.h"
#include "settings.h"
#include "storage_keys.h"
#include "undo_screen.h"

static Window *s_cat_win, *s_split_win, *s_option_win;

static int s_cat;  // the one picked for the new spend

static void set_split(int ways) {
  g_new_spend.spend.split = ways;
  if (setting_is_on(KEY_WHERE_FIRST)) new_spend_save();  // the questions have been asked
  else {
    memset(g_new_spend.answers, 0, sizeof(g_new_spend.answers));
    ask_screen_start(0, new_spend_save);
  }
}

static void cat_pick(int item) {
  s_cat = item;
  strncpy(g_new_spend.spend.cat, cats_name(item), NAME_SIZE - 1);
  if (setting_is_on(KEY_SPLITTING)) window_stack_push(s_split_win, true);
  else set_split(1);
}
static List s_cat_list = {.count = cats_count, .name = cats_name, .pick = cat_pick,
                          .color = cats_color, .text_color = cats_text_color};

// How many ways a spend is split, counting from one. The same list is in src/pkjs/spends.js.
static const char *SPLITS[] = {"Personal", "Joint", "Three ways", "Four ways", "Five ways",
                               "Six ways", "Seven ways", "Eight ways", "Nine ways", "Ten ways"};
static int split_count(void) { return ARRAY_LENGTH(SPLITS); }
static const char *split_name(int item) { return SPLITS[item]; }
static void split_pick(int item) { set_split(item + 1); }
// Every item has the category's colour
static GColor split_color(int item) { return cats_color(s_cat); }
static GColor split_text_color(int item) { return cats_text_color(s_cat); }
static List s_split_list = {.count = split_count, .name = split_name, .pick = split_pick,
                            .color = split_color, .text_color = split_text_color};

// The menu that opens from £0.00. To add an option, add its name and what it does.
static const struct { const char *name; void (*start)(void); } OPTIONS[] = {
  {"Undo last", undo_screen_open},
};
static int option_count(void) { return ARRAY_LENGTH(OPTIONS); }
static const char *option_name(int item) { return OPTIONS[item].name; }
static void option_pick(int item) { OPTIONS[item].start(); }
// The same colour as the ring around the amount
static GColor option_color(int item) { return amount_view_ring_color(); }
static GColor option_text_color(int item) { return amount_view_text_color(); }
static List s_option_list = {.count = option_count, .name = option_name, .pick = option_pick,
                             .color = option_color, .text_color = option_text_color};

void menus_create(void) {
  s_cat_win = list_create(&s_cat_list);
  s_split_win = list_create(&s_split_list);
  s_option_win = list_create(&s_option_list);
}
static void open_categories_on(int item) {
  s_cat_list.start = item;
  window_stack_push(s_cat_win, true);
}
void menus_open_categories(void) { open_categories_on(0); }
void menus_guess_category(const char *name, bool sure) {
  int item = cats_count() - 1;
  while (item >= 0 && strcmp(cats_name(item), name) != 0) item--;
  if (item >= 0 && sure) cat_pick(item);
  else open_categories_on(item < 0 ? 0 : item);
}
void menus_open_options(void) { window_stack_push(s_option_win, true); }
void menus_refresh_categories(void) { list_refresh(&s_cat_list); }
