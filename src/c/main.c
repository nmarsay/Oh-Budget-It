#include <pebble.h>
#include "amount_screen.h"
#include "ask_screen.h"
#include "currency.h"
#include "graph_screen.h"
#include "menus.h"
#include "phone.h"
#include "settings.h"
#include "undo_screen.h"
#include "where_screen.h"

// The screens go: amount, category, split, questions, done. Or, where first: amount, where, what,
// category, split, done. The README lists the files.
int main(void) {
  cats_load();
  currency_load();
  graph_screen_create();
  menus_create();
  undo_screen_create();
  ask_screen_create();
  where_screen_create();
  phone_open();
  amount_screen_open();
  app_event_loop();
}
