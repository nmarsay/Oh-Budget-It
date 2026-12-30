#pragma once
#include <pebble.h>
#include "text.h"

// A list to pick from. It is upside down on the watch: the first item is at the bottom, where
// the list opens, so the Up button that raised the amount carries on to the next item.
typedef struct {
  int (*count)(void);
  const char *(*name)(int item);
  void (*pick)(int item);
  // The highlight bar's colour and its text's, for each item
  GColor (*color)(int item);
  GColor (*text_color)(int item);
  int start;        // the item it opens on, if not the first
  MenuLayer *menu;  // only while the list is open
  Font font;
} List;

// Makes a screen that shows the list
Window *list_create(List *list);

// Shows the new items, if the list is open while they change
void list_refresh(List *list);
