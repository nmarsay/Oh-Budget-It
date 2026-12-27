#include "new_spend.h"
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
  int share = (s->pence + s->split / 2) / s->split;  // to the nearest penny
  char text[DONE_TEXT_SIZE];
  snprintf(text, sizeof(text), "%s\n£%d.%02d\n%s", s->split > 1 ? "Your share" : "Saved",
           share / 100, share % 100, s->cat);
  done_screen_open(true, text);
}
