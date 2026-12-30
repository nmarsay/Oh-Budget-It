#include "new_spend.h"
#include "currency.h"
#include "done_screen.h"

QueuedSpend g_new_spend;

void new_spend_save(void) {
  Spend *s = &g_new_spend.spend;
  s->time = time(NULL);
  if (!queue_add(&g_new_spend)) {
    done_screen_open(false, "NOT saved\nWatch is full.\nOpen phone app");
    return;
  }
  history_add(s);
  char text[DONE_TEXT_SIZE], cost[MONEY_SIZE];
  money_write(cost, spend_share(s));
  snprintf(text, sizeof(text), "%s\n%s\n%s", s->split > 1 ? "Your share" : "Saved",
           cost, s->cat);
  done_screen_open(true, text);
}
