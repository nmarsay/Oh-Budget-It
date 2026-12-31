#pragma once
#include <pebble.h>
#include "budget.h"

// What had been spent by the end of each day of the pay period, for the line graphs. The phone
// works it out, and only sends it when those graphs are chosen.

#define MAX_DAYS 35  // the longest pay period is five weeks
#define DAYS_SIZE (5 + (1 + MAX_CATS) * (5 + MAX_DAYS))  // bytes in the longest message; see days.c

void days_set(const uint8_t *data, int size);
void days_load(void);  // call this before days_spent()

// Fills in the total spent up to each day from 1 to today, in pence. The rest of the pay period
// is left alone, and 0 is for before it started. Line 0 is all the categories together.
void days_spent(const Budget *b, int line, int32_t spent[1 + MAX_DAYS]);
