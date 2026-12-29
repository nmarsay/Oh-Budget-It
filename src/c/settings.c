#include "settings.h"
#include "storage_keys.h"

// The categories until the phone sends the list from its settings page. The same list is
// in src/pkjs/settings.js.
static const char *DEFAULT_CATS[] = {"Groceries", "Eating out", "Transport", "Leisure",
                                     "Shopping", "Holidays", "Charity", "Bills", "General"};

static char s_cats[MAX_CATS][NAME_SIZE];
static int s_num_cats;
static uint8_t s_colors[MAX_CATS];  // as GColor8. 0 until the phone sends them.

void cats_load(void) {
  persist_read_data(KEY_COLORS, s_colors, sizeof(s_colors));
  s_num_cats = persist_read_int(KEY_NUM_CATS);
  if (s_num_cats > MAX_CATS) s_num_cats = MAX_CATS;
  for (int i = 0; i < s_num_cats; i++) {
    persist_read_string(KEY_FIRST_CAT + i, s_cats[i], NAME_SIZE);
  }
  if (s_num_cats > 0) return;
  s_num_cats = ARRAY_LENGTH(DEFAULT_CATS);
  for (int i = 0; i < s_num_cats; i++) strncpy(s_cats[i], DEFAULT_CATS[i], NAME_SIZE - 1);
}
int cats_count(void) { return s_num_cats; }
const char *cats_name(int item) { return s_cats[item]; }

bool cats_set(const char *text) {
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

GColor cats_color(int item) {
  uint8_t color = s_colors[item] ? s_colors[item] : GColorVividCeruleanARGB8;
  return (GColor){.argb = PBL_IF_COLOR_ELSE(color, GColorBlackARGB8)};
}
GColor cats_text_color(int item) {
  // How bright each part of a colour is, and how much it counts for. Green looks the brightest.
  static const uint8_t LIGHT[] = {0, 1, 4, 11};
  GColor c = cats_color(item);
  return 2 * LIGHT[c.r] + 7 * LIGHT[c.g] + LIGHT[c.b] >= 20 ? GColorBlack : GColorWhite;
}
bool cats_set_colors(const uint8_t *data, int size) {
  if (size > MAX_CATS) size = MAX_CATS;
  if (memcmp(s_colors, data, size) == 0) return false;
  memcpy(s_colors, data, size);
  persist_write_data(KEY_COLORS, s_colors, sizeof(s_colors));
  return true;
}

TotalGraph total_graph(void) { return persist_read_int(KEY_TOTAL_GRAPH); }
void total_graph_set(int choice) {
  if (choice != (int)total_graph()) persist_write_int(KEY_TOTAL_GRAPH, choice);
}

bool setting_is_on(int key) { return persist_read_bool(key); }
void setting_turn(int key, bool on) {
  // The phone sends every setting each time the app opens, and few have changed
  if (setting_is_on(key) != on) persist_write_bool(key, on);
}
