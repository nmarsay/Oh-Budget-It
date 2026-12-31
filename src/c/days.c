#include "days.h"
#include "storage_keys.h"

// The message, which src/pkjs/budget.js makes. After when the pay period starts and how many days
// have been counted, it has a row for each line with something spent: the number of the line, what
// had been spent on it, then the share of that for each day so far, from 0 to 255.
#define HEAD_SIZE 5
#define ROW_START 5
#define KEY_SIZE 256  // the most that one key holds

static uint8_t s_data[DAYS_SIZE];
static int s_size;

static int32_t read_int(const uint8_t *from) {
  int32_t number;
  memcpy(&number, from, sizeof(number));  // it might not be where a number can be read directly
  return number;
}

void days_load(void) {
  s_size = 0;
  for (int key = KEY_DAYS; s_size < DAYS_SIZE && persist_exists(key); key++) {
    int size = persist_read_data(key, s_data + s_size, DAYS_SIZE - s_size);
    if (size <= 0) break;
    s_size += size;
    if (size < KEY_SIZE) break;
  }
}
void days_set(const uint8_t *data, int size) {
  if (size > DAYS_SIZE) return;
  days_load();
  if (size == s_size && memcmp(data, s_data, size) == 0) return;
  for (int i = 0; i * KEY_SIZE < DAYS_SIZE; i++) {
    int left = size - i * KEY_SIZE;
    if (left > 0) persist_write_data(KEY_DAYS + i, data + i * KEY_SIZE, left < KEY_SIZE ? left : KEY_SIZE);
    else persist_delete(KEY_DAYS + i);
  }
}

void days_spent(const Budget *b, int line, int32_t spent[1 + MAX_DAYS]) {
  int today = budget_day(b), now = b->lines[line].spent, days = 0;
  const uint8_t *row = NULL;
  if (s_size > HEAD_SIZE && read_int(s_data) == b->start && s_data[4] <= MAX_DAYS) {
    days = s_data[4];
    for (int at = HEAD_SIZE; at + ROW_START + days <= s_size; at += ROW_START + days) {
      if (s_data[at] == line) row = s_data + at;
    }
  }
  spent[0] = 0;
  for (int day = 1; day < today; day++) {
    // The watch doesn't know which days its own latest spends changed, so they all count as today
    spent[day] = spent[day - 1];
    if (row && day <= days) spent[day] = (int64_t)read_int(row + 1) * row[ROW_START + day - 1] / 255;
    if (spent[day] > now) spent[day] = now;  // some has been undone
  }
  spent[today] = now;
}
