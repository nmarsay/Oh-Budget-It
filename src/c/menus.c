#include "menus.h"
#include "ask_screen.h"
#include "list.h"
#include "new_spend.h"
#include "settings.h"
#include "storage_keys.h"
#include "undo_screen.h"

static Window *s_cat_win, *s_split_win, *s_option_win;

static void set_split(int ways) {
  g_new_spend.spend.split = ways;
  ask_screen_start();
}

static void cat_pick(int item) {
  strncpy(g_new_spend.spend.cat, cats_name(item), NAME_SIZE - 1);
  if (setting_is_on(KEY_SPLITTING)) window_stack_push(s_split_win, true);
  else set_split(1);
}
static List s_cat_list = {.count = cats_count, .name = cats_name, .pick = cat_pick};

// How many ways a spend is split, counting from one. The same list is in src/pkjs/spends.js.
static const char *SPLITS[] = {"Personal", "Joint", "Three ways", "Four ways", "Five ways",
                               "Six ways", "Seven ways", "Eight ways", "Nine ways", "Ten ways"};
static int split_count(void) { return ARRAY_LENGTH(SPLITS); }
static const char *split_name(int item) { return SPLITS[item]; }
static void split_pick(int item) { set_split(item + 1); }
static List s_split_list = {.count = split_count, .name = split_name, .pick = split_pick};

// The menu that opens from £0.00. To add an option, add its name and what it does.
static const struct { const char *name; void (*start)(void); } OPTIONS[] = {
  {"Undo last", undo_screen_open},
};
static int option_count(void) { return ARRAY_LENGTH(OPTIONS); }
static const char *option_name(int item) { return OPTIONS[item].name; }
static void option_pick(int item) { OPTIONS[item].start(); }
static List s_option_list = {.count = option_count, .name = option_name, .pick = option_pick};

void menus_create(void) {
  s_cat_win = list_create(&s_cat_list);
  s_split_win = list_create(&s_split_list);
  s_option_win = list_create(&s_option_list);
}
void menus_open_categories(void) { window_stack_push(s_cat_win, true); }
void menus_open_options(void) { window_stack_push(s_option_win, true); }
void menus_refresh_categories(void) { list_refresh(&s_cat_list); }
