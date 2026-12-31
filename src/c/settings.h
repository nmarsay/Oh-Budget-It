#pragma once
#include <pebble.h>
#include "spends.h"

// The watch's copy of the settings, which come from the settings page on the phone.

#define MAX_CATS 20           // this and NAME_SIZE are in src/pkjs/settings.js too

void cats_load(void);
int cats_count(void);
const char *cats_name(int item);
// Takes the list from the phone, with commas between the names. Returns true if it is new.
bool cats_set(const char *text);

// The colour for a place in the list, and black or white, whichever is easier to read on it.
// Black and white watches always give white on black.
GColor cats_color(int item);
GColor cats_text_color(int item);

// How to draw the graph of the total: as a ring like the categories' graphs, or as a donut with a
// slice for each category. The whole donut is either the target or what has been spent. The last
// one makes the total and the categories all line graphs. The numbers are the ones the phone sends.
// Black and white watches use the ring in place of a donut.
typedef enum { TOTAL_PROGRESS, TOTAL_BUDGET_DONUT, TOTAL_SPENDING_DONUT, TOTAL_LINES } TotalGraph;
TotalGraph total_graph(void);
void total_graph_set(int choice);

// Settings that are on or off, by their key in storage_keys.h
bool setting_is_on(int key);
void setting_turn(int key, bool on);
