#include "settings.h"
#include "storage_keys.h"

// The categories until the phone sends the list from its settings page. The same list is
// in src/pkjs/settings.js.
static const char *DEFAULT_CATS[] = {"Groceries", "Eating out", "Transport", "Entertainment",
                                     "Shopping", "Holidays", "Charity", "Bills", "General"};

static char s_cats[MAX_CATS][NAME_SIZE];
static int s_num_cats;

void cats_load(void) {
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

bool setting_is_on(int key) { return persist_read_bool(key); }
void setting_turn(int key, bool on) {
  // The phone sends every setting each time the app opens, and few have changed
  if (setting_is_on(key) != on) persist_write_bool(key, on);
}
