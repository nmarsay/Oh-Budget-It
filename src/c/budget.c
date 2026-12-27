#include "budget.h"
#include "storage_keys.h"

// Reads what is stored, and moves on to the next pay period if this one has ended
static bool read_stored(Budget *b) {
  *b = (Budget){0};
  if (persist_read_data(KEY_BUDGET, b, sizeof(*b)) <= 0) return false;
  while (b->next && time(NULL) >= b->next) {
    b->start = b->next;
    b->next = b->after;
    b->after = 0;
    for (int i = 0; i <= MAX_CATS; i++) b->lines[i].spent = 0;
  }
  return b->next > b->start;
}

static void add(Budget *b, const Spend *s) {
  if (s->split == 0 || s->time < b->start || s->time >= b->next) return;
  Spend spend = *s;
  spend.split = abs(s->split);
  int share = spend_share(&spend) * (s->split < 0 ? -1 : 1);
  b->lines[0].spent += share;
  for (int i = 0; i < cats_count(); i++) {
    if (strcmp(cats_name(i), s->cat) == 0) b->lines[i + 1].spent += share;
  }
}

void budget_set(const uint8_t *data, int size) {
  if (size <= (int)sizeof(Budget)) persist_write_data(KEY_BUDGET, data, size);
}
void budget_add(const Spend *s) {
  Budget b;
  if (!read_stored(&b)) return;
  add(&b, s);
  persist_write_data(KEY_BUDGET, &b, sizeof(b));
}
bool budget_load(Budget *b) {
  if (!read_stored(b)) return false;
  for (int i = 0; i < queue_count(); i++) {
    QueuedSpend q;
    queue_read(i, &q);
    add(b, &q.spend);
  }
  return true;
}

// Between two midnights. They can be an hour out when the clocks change.
static int days_between(int32_t from, int32_t to) {
  return (to - from + SECONDS_PER_DAY / 2) / SECONDS_PER_DAY;
}
int budget_days(const Budget *b) { return days_between(b->start, b->next); }
int budget_day(const Budget *b) {
  int day = days_between(b->start, time_start_of_today()) + 1;
  return day < 1 ? 1 : day > budget_days(b) ? budget_days(b) : day;
}
