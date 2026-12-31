#include "phone.h"
#include "amount_screen.h"
#include "budget.h"
#include "currency.h"
#include "days.h"
#include "done_screen.h"
#include "graph_screen.h"
#include "menus.h"
#include "new_spend.h"
#include "settings.h"
#include "spends.h"
#include "storage_keys.h"
#include "where_screen.h"

static bool s_sending;
static PhoneCheck s_check;  // waiting to be sent, ahead of the queue

static bool send_check(void) {
  DictionaryIterator *it;
  if (app_message_outbox_begin(&it) != APP_MSG_OK) return false;
  dict_write_int32(it, MESSAGE_KEY_Check, s_check);
  dict_write_cstring(it, MESSAGE_KEY_Where, g_new_spend.answers[0]);
  dict_write_cstring(it, MESSAGE_KEY_What, g_new_spend.answers[1]);
  return app_message_outbox_send() == APP_MSG_OK;
}
void phone_check(PhoneCheck check) {
  s_check = check;
  if (check) phone_send_next();
}

void phone_send_next(void) {
  if (s_sending) return;
  if (s_check) {
    s_sending = send_check();
    s_check = CHECK_NOTHING;
    return;
  }
  if (queue_count() == 0) return;
  QueuedSpend q;
  queue_read(0, &q);
  DictionaryIterator *it;
  if (app_message_outbox_begin(&it) != APP_MSG_OK) return;
  if (q.spend.split <= 0) {
    dict_write_int32(it, MESSAGE_KEY_Undo, q.spend.time);
  } else {
    dict_write_int32(it, MESSAGE_KEY_Time, q.spend.time);
    dict_write_int32(it, MESSAGE_KEY_Amount, q.spend.pence);
    dict_write_cstring(it, MESSAGE_KEY_Category, q.spend.cat);
    dict_write_int32(it, MESSAGE_KEY_Split, q.spend.split);
    dict_write_cstring(it, MESSAGE_KEY_Where, q.answers[0]);
    dict_write_cstring(it, MESSAGE_KEY_What, q.answers[1]);
  }
  s_sending = app_message_outbox_send() == APP_MSG_OK;
}
static void sent(DictionaryIterator *it, void *ctx) {
  s_sending = false;
  if (dict_find(it, MESSAGE_KEY_Check)) {
    phone_send_next();
    return;
  }
  QueuedSpend q;
  queue_read(0, &q);
  queue_remove_first();
  budget_add(&q.spend);
  if (queue_count() > 0) phone_send_next();
  else done_screen_all_sent();
}
static void failed(DictionaryIterator *it, AppMessageResult r, void *ctx) { s_sending = false; }

static void receive_setting(DictionaryIterator *it, uint32_t message_key, int key) {
  Tuple *t = dict_find(it, message_key);
  if (t) setting_turn(key, t->value->int32 != 0);
}
static void received(DictionaryIterator *it, void *ctx) {
  Tuple *cats = dict_find(it, MESSAGE_KEY_Categories);
  if (cats && cats->type == TUPLE_CSTRING && cats_set(cats->value->cstring)) menus_refresh_categories();
  receive_setting(it, MESSAGE_KEY_Splitting, KEY_SPLITTING);
  Tuple *check = dict_find(it, MESSAGE_KEY_Check), *sure = dict_find(it, MESSAGE_KEY_Sure);
  if (check && sure) {
    Tuple *text = dict_find(it, MESSAGE_KEY_Where);
    if (!text) text = dict_find(it, MESSAGE_KEY_What);
    if (!text) text = dict_find(it, MESSAGE_KEY_Category);
    if (text) where_answer(check->value->int32, text->value->cstring, sure->value->int32);
    return;
  }
  Tuple *shops = dict_find(it, MESSAGE_KEY_Shops);
  if (shops) where_set_shops(shops->value->cstring);
  receive_setting(it, MESSAGE_KEY_WhereFirst, KEY_WHERE_FIRST);
  receive_setting(it, MESSAGE_KEY_SkipNoTarget, KEY_SKIP_NO_TARGET);
  Tuple *currency = dict_find(it, MESSAGE_KEY_Currency);
  if (currency && currency->type == TUPLE_CSTRING && currency_set(currency->value->cstring)) {
    amount_screen_refresh();
  }
  Tuple *total = dict_find(it, MESSAGE_KEY_TotalGraph);
  if (total) total_graph_set(total->value->int32);
  // When the history was last deleted on the phone
  Tuple *cleared = dict_find(it, MESSAGE_KEY_Cleared);
  if (cleared) history_clear(cleared->value->int32);
  // The phone sends its latest spend, for a watch that has none in its history. If there is
  // a queue, that spend may be about to change.
  Tuple *when = dict_find(it, MESSAGE_KEY_Time), *pence = dict_find(it, MESSAGE_KEY_Amount);
  Tuple *cat = dict_find(it, MESSAGE_KEY_Category), *split = dict_find(it, MESSAGE_KEY_Split);
  if (when && pence && cat && split && queue_count() == 0 && !history_exists()) {
    Spend s = {.time = when->value->int32, .pence = pence->value->int32,
               .split = split->value->int32};
    strncpy(s.cat, cat->value->cstring, NAME_SIZE - 1);
    history_add(&s);
  }
  Tuple *budget = dict_find(it, MESSAGE_KEY_Budget);
  if (budget) budget_set(budget->value->data, budget->length);
  Tuple *days = dict_find(it, MESSAGE_KEY_Days);
  if (days) days_set(days->value->data, days->length);
  graph_screen_refresh();
  if (dict_find(it, MESSAGE_KEY_Ready)) phone_send_next();
}

void phone_open(void) {
  app_message_register_inbox_received(received);
  app_message_register_outbox_sent(sent);
  app_message_register_outbox_failed(failed);
  // Room for the longest list of categories with the budget, days and settings, and the longest spend
  app_message_open(MAX_CATS * NAME_SIZE + sizeof(Budget) + DAYS_SIZE + 540, 256);
}
