#include "spends.h"
#include "storage_keys.h"

int spend_share(const Spend *s) { return (s->pence + s->split / 2) / s->split; }

#define MAX_QUEUE 30
#define MAX_HISTORY 7         // one key holds up to 256 bytes

// The queue goes round its keys in a circle, so sending a spend doesn't move the others.
// One number says which are waiting, so they can't get out of step: the position of the first,
// times 256, plus how many there are.
static int queue_start(void) { return persist_read_int(KEY_QUEUE) / 256; }
int queue_count(void) { return persist_read_int(KEY_QUEUE) % 256; }
static void set_queue(int start, int count) {
  persist_write_int(KEY_QUEUE, count > 0 ? start * 256 + count : 0);
}
static int queue_key(int i) { return KEY_FIRST_SPEND + (queue_start() + i) % MAX_QUEUE; }

bool queue_add(const QueuedSpend *q) {
  int n = queue_count();
  if (n >= MAX_QUEUE) return false;
  // Spends without any answers are stored as just the first part
  int size = q->answers[0][0] || q->answers[1][0] ? sizeof(*q) : sizeof(q->spend);
  if (persist_write_data(queue_key(n), q, size) != size) return false;
  set_queue(queue_start(), n + 1);
  return true;
}
void queue_read(int i, QueuedSpend *q) {
  // Spends queued by version 1.4.0 have no split
  *q = (QueuedSpend){.spend = {.split = 1}};
  persist_read_data(queue_key(i), q, sizeof(*q));
}
void queue_remove_first(void) {
  int n = queue_count(), key = queue_key(0);
  if (n == 0) return;
  set_queue((queue_start() + 1) % MAX_QUEUE, n - 1);
  persist_delete(key);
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

bool history_exists(void) { return persist_exists(KEY_HISTORY); }
bool history_last(Spend *s) {
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  if (n > 0) *s = history[n - 1];
  return n > 0;
}
void history_add(const Spend *s) {
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  if (n == MAX_HISTORY) memmove(history, history + 1, --n * sizeof(Spend));
  history[n] = *s;
  save_history(history, n + 1);
}
void history_remove_last(void) {
  Spend history[MAX_HISTORY];
  int n = load_history(history);
  if (n > 0) save_history(history, n - 1);
}
void history_clear(int32_t time) {
  Spend history[MAX_HISTORY];
  int n = load_history(history), old = 0;
  while (old < n && history[old].time <= time) old++;
  if (old > 0) save_history(history + old, n - old);
}
