#pragma once
#include <pebble.h>

// Draws the amount being entered, with a coloured ring around it that fills as
// the amount goes up.

Layer *amount_view_create(GRect frame);

// Show a new amount. The highlight box sits on the pence or the pounds.
void amount_view_set(int pounds, int pence, bool editing_pence);

// Bounce the highlighted number up (dir > 0) or down (dir < 0).
void amount_view_bounce(int dir);

// The time in milliseconds, for timing animations and button holds.
int64_t now_ms(void);
