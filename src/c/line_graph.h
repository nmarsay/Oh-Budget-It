#pragma once
#include <pebble.h>
#include "budget.h"

// A line graph of what has been spent on each day of the pay period. A dashed line shows an even
// share of the target.

// Line 0 is all the categories together. Shown is how much of the spending line to draw, up to
// TRIG_MAX_ANGLE for all of it. Call days_load() first.
void line_graph_draw(GContext *ctx, GRect bounds, const Budget *b, int line, const char *name,
                     GColor color, int shown);
