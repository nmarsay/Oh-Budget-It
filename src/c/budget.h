#pragma once
#include <pebble.h>
#include "settings.h"

// How much has been spent in this pay period. The phone works it out and the watch keeps the
// answer, so it can be shown without the phone.

typedef struct { int32_t target, spent; } BudgetLine;  // pence. A target of 0 means none.

// src/pkjs/budget.js sends this, without the lines that aren't used
typedef struct {
  int32_t start, next, after;       // this pay day and the next two, as times
  BudgetLine lines[1 + MAX_CATS];   // the total, then each category in order
} Budget;

void budget_set(const uint8_t *data, int size);

// Adds a spend that the phone now has, or takes one away if it is an undo
void budget_add(const Spend *s);

// Includes the spends that are still waiting for the phone. Returns false if the phone hasn't
// sent the budget for this pay period.
bool budget_load(Budget *b);

// Which day of the pay period it is, counting from 1, and how many it has
int budget_day(const Budget *b);
int budget_days(const Budget *b);
